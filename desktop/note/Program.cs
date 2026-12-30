using System;
using System.IO;
using System.Threading;
using System.Windows.Forms;

namespace KiboWebNote;

/** The icon by the clock that writes down a word. It is a program of its own, so that it works while KiboWeb is closed. */
static class Program
{
    /** This program is in <KiboWeb>\desktop\app. */
    public static readonly string App = Path.GetDirectoryName(Application.ExecutablePath)!;
    public static readonly string Folder = Path.GetFullPath(Path.Combine(App, "..", ".."));

    [STAThread]
    static void Main(string[] with)
    {
        // Windows and KiboWeb open it quietly; opened by hand it shows the note.
        var quiet = Array.IndexOf(with, "--quiet") >= 0;
        using var only = new Mutex(true, @"Local\KiboWebNote", out var first);
        using var wake = new EventWaitHandle(false, EventResetMode.AutoReset, @"Local\KiboWebNoteShow");
        if (!first) { if (!quiet) { Native.AllowSetForegroundWindow(-1); wake.Set(); } return; }

        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        WithWindows.FirstTime();
        using var note = new NoteWindow();
        // The handle has to exist before another thread may call the window.
        _ = note.Handle;
        using var tray = new Tray(note);
        var waiting = ThreadPool.RegisterWaitForSingleObject(wake, (_, _) => note.BeginInvoke((Action)note.Open), null, Timeout.Infinite, false);
        if (!quiet) note.BeginInvoke((Action)note.Open);
        Application.Run();
        waiting.Unregister(null);
    }
}
