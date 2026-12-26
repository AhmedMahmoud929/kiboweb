using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using Timer = System.Windows.Forms.Timer;

namespace KiboWebWidget;

/** A window without a frame that shows KiboWeb's own page /widget. */
sealed class WidgetWindow : Form
{
    /** As wide as the page is made for, and its distance from the edges of the screen, at 100%. */
    const int PageWidth = 340, Margin_ = 20;
    /** The first start builds the page, which takes a while. */
    static readonly TimeSpan Patience = TimeSpan.FromSeconds(120);

    readonly Settings settings = Settings.Load();
    readonly Server server;
    readonly WebView2 web = new() { Dock = DockStyle.Fill, DefaultBackgroundColor = Color.FromArgb(243, 246, 243) };
    readonly NotifyIcon tray = new() { Text = "KiboWeb" };
    readonly ContextMenuStrip menu = new();
    readonly Timer look = new() { Interval = 2000 };

    enum View { Nothing, Offline, Page }
    View shown = View.Nothing;
    string offlineState = "starting";
    int pageHeight = 200;
    DateTime? startedAt;
    bool looking, placed, quitting;

    public WidgetWindow()
    {
        server = new Server(settings);
        AutoScaleMode = AutoScaleMode.None;
        FormBorderStyle = FormBorderStyle.None;
        ShowInTaskbar = false;
        StartPosition = FormStartPosition.Manual;
        Text = "KiboWeb";
        Icon = tray.Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        TopMost = settings.OnTop;
        Controls.Add(web);

        menu.Opening += (_, e) => { FillMenu(); e.Cancel = false; };
        tray.ContextMenuStrip = menu;
        tray.MouseClick += (_, e) => { if (e.Button == MouseButtons.Left) ComeBack(); };
        tray.Visible = true;
        look.Tick += (_, _) => Look();
    }

    /** Not in Alt+Tab, and it does not take the keyboard when it appears. */
    protected override CreateParams CreateParams { get { var p = base.CreateParams; p.ExStyle |= 0x80; return p; } }
    protected override bool ShowWithoutActivation => true;

    protected override void OnHandleCreated(EventArgs e) { base.OnHandleCreated(e); Native.Round(Handle); }

    protected override async void OnLoad(EventArgs e)
    {
        base.OnLoad(e);
        Fit();
        placed = true;
        if (settings.IsNew)
        {
            Settings.WithWindows = true;
            Settings.AddToStartMenu();
            settings.Save();
        }
        try
        {
            await web.EnsureCoreWebView2Async(await CoreWebView2Environment.CreateAsync(null, Path.Combine(Settings.Folder, "web")));
        }
        catch (Exception problem)
        {
            MessageBox.Show(this, $"The widget needs Microsoft Edge WebView2, a free part of Windows.\n\nhttps://developer.microsoft.com/microsoft-edge/webview2\n\n{problem.Message}", "KiboWeb", MessageBoxButtons.OK, MessageBoxIcon.Warning);
            Quit();
            return;
        }
        var page = web.CoreWebView2;
        page.Settings.AreDefaultContextMenusEnabled = false;
        page.Settings.AreDevToolsEnabled = false;
        page.Settings.AreBrowserAcceleratorKeysEnabled = false;
        page.Settings.IsZoomControlEnabled = false;
        page.Settings.IsStatusBarEnabled = false;
        // Lets the page say which parts move the window. Older versions of WebView2 lack it: then the menu still moves it to a corner.
        try { page.Settings.IsNonClientRegionSupportEnabled = true; } catch (Exception problem) when (problem is NotImplementedException or InvalidCastException) { }
        page.NewWindowRequested += (_, a) => { a.Handled = true; OpenSite(a.Uri); };
        page.NavigationStarting += (_, a) => { if (a.Uri != Server.Site + "/widget" && !a.Uri.StartsWith("data:") && a.Uri != "about:blank") { a.Cancel = true; OpenSite(a.Uri); } };
        page.NavigationCompleted += (_, a) => { if (!a.IsSuccess && shown == View.Page) ShowOffline("starting"); };
        page.WebMessageReceived += (_, a) => OnMessage(a);
        page.ProcessFailed += (_, _) => BeginInvoke((Action)(() => shown = View.Nothing));

        if (!await server.Answers() && !settings.Stopped) StartServer();
        look.Start();
        Look();
    }

    /** Every two seconds: is KiboWeb there, and is something filling the screen? */
    async void Look()
    {
        var top = settings.OnTop && !Native.IsScreenTaken();
        if (TopMost != top) { TopMost = top; if (!top && settings.OnTop) SendToBack(); }
        if (looking || shown == View.Page) return;
        looking = true;
        try
        {
            if (await server.Answers()) { startedAt = null; shown = View.Page; web.CoreWebView2.Navigate(Server.Site + "/widget"); return; }
            var waits = startedAt != null && DateTime.UtcNow - startedAt < Patience && server.IsMine;
            ShowOffline(waits ? "starting" : settings.Stopped || startedAt == null ? "stopped" : "failed");
        }
        finally { looking = false; }
    }

    void StartServer()
    {
        settings.Stopped = false;
        settings.Save();
        startedAt = DateTime.UtcNow;
        ShowOffline(server.Start() ? "starting" : "failed");
    }

    void ShowOffline(string state)
    {
        offlineState = state;
        if (shown == View.Offline) { web.CoreWebView2.PostWebMessageAsJson($"\"{state}\""); return; }
        shown = View.Offline;
        using var reader = new StreamReader(typeof(WidgetWindow).Assembly.GetManifestResourceStream("offline.html")!);
        web.CoreWebView2.NavigateToString(reader.ReadToEnd());
    }

    void OnMessage(CoreWebView2WebMessageReceivedEventArgs a)
    {
        if (new System.Web.Script.Serialization.JavaScriptSerializer().DeserializeObject(a.WebMessageAsJson) is not Dictionary<string, object> message) return;
        switch (message.TryGetValue("type", out var type) ? type as string : null)
        {
            case "height": if (message.TryGetValue("value", out var value)) { pageHeight = Math.Max(60, Math.Min(900, Convert.ToInt32(value))); Fit(); } break;
            case "menu": OpenMenu(); break;
            case "start": StartServer(); break;
            case "offline": if (shown == View.Page) shown = View.Nothing; break;
            case "offline-ready": web.CoreWebView2.PostWebMessageAsJson($"\"{offlineState}\""); break;
        }
    }

    int Scaled(int size) => (int)Math.Round(size * DeviceDpi / 96.0);

    /** Gives the window the size of the page. Its top right corner stays, unless it would leave the screen. */
    void Fit()
    {
        var size = new Size(Scaled(PageWidth), Scaled(pageHeight));
        var home = Screen.PrimaryScreen.WorkingArea;
        var right = settings.Right ?? home.Right - Scaled(Margin_);
        var top = settings.Top ?? home.Top + Scaled(Margin_);
        var area = Screen.FromPoint(new Point(right - size.Width / 2, top + 10)).WorkingArea;
        var x = Math.Max(area.Left, Math.Min(area.Right - size.Width, right - size.Width));
        var y = Math.Max(area.Top, Math.Min(area.Bottom - size.Height, top));
        var before = placed;
        placed = false;
        Bounds = new Rectangle(new Point(x, y), size);
        placed = before;
    }

    protected override void OnMove(EventArgs e)
    {
        base.OnMove(e);
        // Only where he put it, not where Fit had to push it.
        if (!placed || WindowState != FormWindowState.Normal) return;
        settings.Right = Right;
        settings.Top = Top;
    }
    protected override void OnResizeEnd(EventArgs e) { base.OnResizeEnd(e); settings.Save(); }
    protected override void OnDpiChanged(DpiChangedEventArgs e) { base.OnDpiChanged(e); BeginInvoke((Action)Fit); }

    public void ComeBack()
    {
        Show();
        Fit();
        TopMost = true;
        BringToFront();
        TopMost = settings.OnTop;
    }

    void OpenMenu() { Native.ToFront(Handle); menu.Show(Cursor.Position); }

    void FillMenu()
    {
        ToolStripMenuItem Item(string text, Action run, bool on = false) => new(text, null, (_, _) => run()) { Checked = on };
        var font = new Font("Segoe UI", 10f);
        menu.Font = font;
        while (menu.Items.Count > 0) menu.Items[0].Dispose();
        menu.Items.Add(Item("Open KiboWeb", () => OpenSite(Server.Site + "/")));
        menu.Items.Add(Visible ? Item("Hide the widget", Hide) : Item("Show the widget", ComeBack));
        menu.Items.Add(Item("Move to the corner", () => { settings.Right = settings.Top = null; settings.Save(); ComeBack(); }));
        menu.Items.Add(new ToolStripSeparator());
        menu.Items.Add(Item("Always on top", () => { settings.OnTop = !settings.OnTop; settings.Save(); TopMost = settings.OnTop; }, settings.OnTop));
        menu.Items.Add(Item("Start with Windows", () => Settings.WithWindows = !Settings.WithWindows, Settings.WithWindows));
        menu.Items.Add(new ToolStripSeparator());
        if (server.IsMine) menu.Items.Add(Item("Stop KiboWeb", StopServer));
        else if (shown != View.Page) menu.Items.Add(Item("Start KiboWeb", StartServer));
        if (File.Exists(Server.Log)) menu.Items.Add(Item("Show the start log", () => Process.Start("notepad.exe", $"\"{Server.Log}\"")));
        menu.Items.Add(Item("Close the widget", Quit));
    }

    void StopServer()
    {
        settings.Stopped = true;
        settings.Save();
        startedAt = null;
        server.Stop();
        ShowOffline("stopped");
    }

    /** Opens a page of KiboWeb in his browser, and nothing else. */
    static void OpenSite(string address)
    {
        if (address.StartsWith(Server.Site + "/")) Process.Start(new ProcessStartInfo(address) { UseShellExecute = true });
    }

    void Quit() { quitting = true; settings.Save(); Close(); }

    protected override void OnFormClosing(FormClosingEventArgs e)
    {
        // Alt+F4 hides it, like the menu does.
        if (!quitting && e.CloseReason == CloseReason.UserClosing) { e.Cancel = true; Hide(); return; }
        look.Stop();
        tray.Visible = false;
        base.OnFormClosing(e);
    }
}
