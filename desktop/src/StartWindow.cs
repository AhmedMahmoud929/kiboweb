using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Win32;
using Timer = System.Windows.Forms.Timer;

namespace KiboWebDesktop;

/** Shown while KiboWeb starts, and when it cannot. Afterwards it is hidden and waits for KiboWeb's window to close. */
sealed class StartWindow : Form
{
    static readonly bool Dark = Registry.GetValue(@"HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize", "AppsUseLightTheme", 1) is 0;
    static readonly Color Ground = ColorTranslator.FromHtml(Dark ? "#0F1613" : "#F3F6F3"), Ink = ColorTranslator.FromHtml(Dark ? "#E7EFEA" : "#10211B");
    static readonly Color Strong = ColorTranslator.FromHtml(Dark ? "#84D2AF" : "#14513F"), OnStrong = ColorTranslator.FromHtml(Dark ? "#0A2219" : "#FFFFFF"), Soft = ColorTranslator.FromHtml(Dark ? "#25322C" : "#DFE7E1");

    readonly Server server = new();
    readonly Browser browser = new();
    readonly Timer look = new() { Interval = 500 };
    readonly Label title = new() { AutoSize = false, TextAlign = ContentAlignment.MiddleCenter, UseMnemonic = false };
    readonly Label text = new() { AutoSize = false, TextAlign = ContentAlignment.TopCenter, UseMnemonic = false };
    readonly Button again, showLog;
    readonly PictureBox logo = new() { SizeMode = PictureBoxSizeMode.Zoom };
    bool closing;

    public StartWindow()
    {
        AutoScaleMode = AutoScaleMode.None;
        FormBorderStyle = FormBorderStyle.FixedDialog;
        MaximizeBox = MinimizeBox = false;
        StartPosition = FormStartPosition.CenterScreen;
        Text = "KiboWeb";
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        BackColor = Ground;
        ForeColor = Ink;
        logo.Image = Image.FromStream(typeof(StartWindow).Assembly.GetManifestResourceStream("logo.png")!);
        again = Action("Try again", Strong, OnStrong, () => _ = Open());
        showLog = Action("Show the log", Soft, Ink, () => Process.Start("notepad.exe", $"\"{Server.Log}\""));
        Controls.AddRange([logo, title, text, again, showLog]);
        look.Tick += (_, _) => { if (browser.IsOpen) browser.Claim(); else Close(); };
    }

    static Button Action(string name, Color back, Color front, Action run)
    {
        var button = new Button { Text = name, BackColor = back, ForeColor = front, FlatStyle = FlatStyle.Flat, AutoSize = false };
        button.FlatAppearance.BorderSize = 0;
        button.Click += (_, _) => run();
        return button;
    }

    protected override void OnHandleCreated(EventArgs e) { base.OnHandleCreated(e); if (Dark) Native.DarkTitle(Handle); Arrange(); }
    protected override void OnDpiChanged(DpiChangedEventArgs e) { base.OnDpiChanged(e); Arrange(); }

    void Arrange()
    {
        int S(int size) => (int)Math.Round(size * DeviceDpi / 96.0);
        ClientSize = new Size(S(400), S(300));
        logo.SetBounds(S(152), S(28), S(96), S(96));
        title.Font = new Font("Segoe UI Semibold", S(20), GraphicsUnit.Pixel);
        title.SetBounds(S(16), S(136), S(368), S(32));
        text.Font = new Font("Segoe UI", S(14), GraphicsUnit.Pixel);
        text.SetBounds(S(32), S(172), S(336), S(64));
        again.Font = showLog.Font = new Font("Segoe UI Semibold", S(14), GraphicsUnit.Pixel);
        again.SetBounds(S(48), S(240), S(144), S(40));
        showLog.SetBounds(S(208), S(240), S(144), S(40));
    }

    void Say(string heading, string more, bool failed = false)
    {
        title.Text = heading;
        text.Text = more;
        again.Visible = failed;
        showLog.Visible = failed && File.Exists(Server.Log);
    }

    protected override void OnShown(EventArgs e) { base.OnShown(e); _ = Open(); }

    async Task Open()
    {
        Say("KiboWeb is starting…", "");
        try
        {
            server.Dispose();
            await server.Start(() => Say("KiboWeb is starting…", "Its code changed, so it is prepared first. This can take a minute."));
            if (closing) return;
            await browser.Open();
            if (closing) return;
            browser.Claim();
            Hide();
            look.Start();
        }
        // Closed while it was starting: whatever breaks then does not matter.
        catch (Exception) when (closing) { }
        catch (Exception problem) { Say("KiboWeb didn’t start", problem is Trouble ? problem.Message : $"{problem.GetType().Name}: {problem.Message}", failed: true); }
    }

    public void ToFront() { if (look.Enabled && browser.IsOpen) browser.ToFront(); else { Activate(); BringToFront(); } }

    protected override async void OnFormClosing(FormClosingEventArgs e)
    {
        base.OnFormClosing(e);
        // Windows does not wait when it shuts down; it ends the server with this program.
        if (closing || e.CloseReason == CloseReason.WindowsShutDown) { server.Dispose(); return; }
        e.Cancel = closing = true;
        look.Stop();
        Hide();
        await server.Stop();
        Close();
    }
}
