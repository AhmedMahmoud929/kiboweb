using System;
using System.Threading;
using System.Windows.Forms;

namespace KiboWebWidget;

static class Program
{
    [STAThread]
    static void Main()
    {
        using var only = new Mutex(true, @"Local\KiboWebWidget", out var first);
        using var wake = new EventWaitHandle(false, EventResetMode.AutoReset, @"Local\KiboWebWidgetShow");
        // Opened a second time: the one that is there comes to the front.
        if (!first) { wake.Set(); return; }

        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        using var window = new WidgetWindow();
        // The handle has to exist before another thread may call the window.
        _ = window.Handle;
        var waiting = ThreadPool.RegisterWaitForSingleObject(wake, (_, _) => window.BeginInvoke((Action)window.ComeBack), null, Timeout.Infinite, false);
        Application.Run(window);
        waiting.Unregister(null);
    }
}
