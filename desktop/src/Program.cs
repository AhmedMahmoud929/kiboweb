using System;
using System.IO;
using System.Threading;
using System.Windows.Forms;

namespace KiboWebDesktop;

/** Opens KiboWeb as a program: starts its server, shows it in a window of its own, and stops the server when that window closes. */
static class Program
{
    /** This program is in <KiboWeb>\desktop\app. */
    public static readonly string Folder = Path.GetFullPath(Path.Combine(Path.GetDirectoryName(Application.ExecutablePath)!, "..", ".."));
    /** The log, the browser profile, and what the last build was made from. */
    public static readonly string Kept = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "KiboWeb");

    [STAThread]
    static void Main()
    {
        using var only = new Mutex(true, @"Local\KiboWebDesktop", out var first);
        using var wake = new EventWaitHandle(false, EventResetMode.AutoReset, @"Local\KiboWebDesktopShow");
        // Opened a second time: the window that is there comes to the front.
        if (!first) { Native.LetOthersToFront(); wake.Set(); return; }

        Taskbar.ClaimThisProgram();
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        Directory.CreateDirectory(Kept);
        StartMenu.Add();
        Note.Start();
        using var window = new StartWindow();
        // The handle has to exist before another thread may call the window.
        _ = window.Handle;
        var waiting = ThreadPool.RegisterWaitForSingleObject(wake, (_, _) => window.BeginInvoke((Action)window.ToFront), null, Timeout.Infinite, false);
        Application.Run(window);
        waiting.Unregister(null);
    }
}
