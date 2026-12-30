using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Windows.Forms;

namespace KiboWebNote;

/** The icon by the clock: a click opens the note, the right button has the rest. */
sealed class Tray : IDisposable
{
    readonly NotifyIcon icon;

    public Tray(NoteWindow note)
    {
        var withWindows = new ToolStripMenuItem("Open with Windows");
        withWindows.Click += (_, _) => { try { WithWindows.On = !WithWindows.On; } catch (Exception) { /* Not allowed here: the tick shows it. */ } };
        var menu = new ContextMenuStrip();
        menu.Items.Add(new ToolStripMenuItem("Write a word", null, (_, _) => note.Open()) { ShortcutKeyDisplayString = note.HasKeys ? NoteWindow.Keys : "" });
        menu.Items.Add("Open KiboWeb", null, (_, _) => OpenKiboWeb());
        menu.Items.Add(new ToolStripSeparator());
        menu.Items.Add(withWindows);
        menu.Items.Add("Close", null, (_, _) => Application.Exit());
        menu.Opening += (_, _) => withWindows.Checked = WithWindows.On;
        icon = new NotifyIcon
        {
            Icon = new Icon(Icon.ExtractAssociatedIcon(Application.ExecutablePath)!, SystemInformation.SmallIconSize),
            Text = note.HasKeys ? $"KiboWeb: write a word ({NoteWindow.Keys})" : "KiboWeb: write a word",
            ContextMenuStrip = menu,
            Visible = true,
        };
        icon.MouseClick += (_, e) => { if (e.Button == MouseButtons.Left) note.Toggle(); };
    }

    static void OpenKiboWeb()
    {
        var program = Path.Combine(Program.App, "KiboWeb.exe");
        try { using (Process.Start(program)) { } }
        catch (Exception e) { MessageBox.Show($"KiboWeb could not be opened: {e.Message}", "KiboWeb"); }
    }

    public void Dispose() { icon.Visible = false; icon.Dispose(); }
}
