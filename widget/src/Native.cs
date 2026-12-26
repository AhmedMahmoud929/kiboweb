using System;
using System.Drawing;
using System.Runtime.InteropServices;

namespace KiboWebWidget;

static class Native
{
    [DllImport("dwmapi.dll")] static extern int DwmSetWindowAttribute(IntPtr window, int attribute, ref int value, int size);
    [DllImport("shell32.dll")] static extern int SHQueryUserNotificationState(out int state);
    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr window);

    /** Round corners on Windows 11. Windows 10 does not know this and keeps square ones. */
    public static void Round(IntPtr window) { var round = 2; _ = DwmSetWindowAttribute(window, 33, ref round, sizeof(int)); }

    /** A game, a film or a presentation fills the screen. */
    public static bool IsScreenTaken() => SHQueryUserNotificationState(out var state) == 0 && state is 2 or 3 or 4;

    /** A menu opened from the tray closes on a click elsewhere only when its window is in front. */
    public static void ToFront(IntPtr window) => SetForegroundWindow(window);
}
