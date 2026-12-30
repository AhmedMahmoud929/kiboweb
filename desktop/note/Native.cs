using System;
using System.Runtime.InteropServices;

namespace KiboWebNote;

static class Native
{
    public const int WM_HOTKEY = 0x312;
    [DllImport("user32.dll")] public static extern bool AllowSetForegroundWindow(int process);
    [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr window);
    [DllImport("user32.dll")] public static extern bool RegisterHotKey(IntPtr window, int id, uint with, uint key);
    [DllImport("user32.dll")] public static extern bool UnregisterHotKey(IntPtr window, int id);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr SendMessage(IntPtr window, int message, IntPtr a, string b);
    [DllImport("dwmapi.dll")] static extern int DwmSetWindowAttribute(IntPtr window, int attribute, ref int value, int size);

    /** The grey text of an empty box, there also while the cursor is in it. */
    public static void Hint(IntPtr box, string text) => SendMessage(box, 0x1501 /* EM_SETCUEBANNER */, (IntPtr)1, text);
    /** Windows 11 only; before it the corners are square. */
    public static void Round(IntPtr window) { var round = 2; _ = DwmSetWindowAttribute(window, 33, ref round, sizeof(int)); }
}
