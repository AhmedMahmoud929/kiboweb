using System;
using System.Runtime.InteropServices;
using System.Windows.Forms;

namespace KiboWebDesktop;

/** Makes the taskbar count the browser's window as KiboWeb: under its icon, and with the shortcut that was pinned. */
static class Taskbar
{
    public const string Id = "KiboWeb.Desktop";

    [DllImport("shell32.dll")] static extern int SetCurrentProcessExplicitAppUserModelID([MarshalAs(UnmanagedType.LPWStr)] string id);
    [DllImport("shell32.dll")] static extern int SHGetPropertyStoreForWindow(IntPtr window, ref Guid kind, out IPropertyStore store);
    [DllImport("shell32.dll", CharSet = CharSet.Unicode)] static extern int SHGetPropertyStoreFromParsingName(string path, IntPtr context, int flags, ref Guid kind, out IPropertyStore store);
    [DllImport("ole32.dll")] static extern int PropVariantClear(ref Value value);

    [ComImport, Guid("886D8EEB-8CF2-4446-8D02-CDBA1DBDCF99"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IPropertyStore
    {
        [PreserveSig] int GetCount(out uint count);
        [PreserveSig] int GetAt(uint index, out Key key);
        [PreserveSig] int GetValue(ref Key key, out Value value);
        [PreserveSig] int SetValue(ref Key key, ref Value value);
        [PreserveSig] int Commit();
    }
    [StructLayout(LayoutKind.Sequential, Pack = 4)] struct Key { public Guid Group; public int Number; }
    /** PROPVARIANT: only texts are used here. */
    [StructLayout(LayoutKind.Sequential)] struct Value { public ushort Kind, A, B, C; public IntPtr Text, Rest; }

    const int Text = 31 /* VT_LPWSTR */, Command = 2, IconPlace = 3, Name = 4, Model = 5;
    static Key KeyOf(int number) => new() { Group = new Guid("9F4C2855-9F79-4B39-A8D0-E1D42DE1D5F3"), Number = number };
    static Guid store = typeof(IPropertyStore).GUID;

    static string? Get(IPropertyStore from, int number)
    {
        var key = KeyOf(number);
        if (from.GetValue(ref key, out var value) != 0) return null;
        var text = value.Kind == Text ? Marshal.PtrToStringUni(value.Text) : null;
        PropVariantClear(ref value);
        return text;
    }

    static void Set(IPropertyStore to, int number, string text)
    {
        var key = KeyOf(number);
        var value = new Value { Kind = Text, Text = Marshal.StringToCoTaskMemUni(text) };
        to.SetValue(ref key, ref value);
        PropVariantClear(ref value);
    }

    public static void ClaimThisProgram() => SetCurrentProcessExplicitAppUserModelID(Id);

    /** The browser gives its window its own mark, and may do it again later: call this from time to time. */
    public static void Claim(IntPtr window)
    {
        if (SHGetPropertyStoreForWindow(window, ref store, out var of) != 0) return;
        try
        {
            var command = $"\"{Application.ExecutablePath}\"";
            if (Get(of, Model) == Id && Get(of, Command) == command) return;
            // Pinning the open window pins KiboWeb, not the browser.
            Set(of, Command, command);
            Set(of, Name, "KiboWeb");
            Set(of, IconPlace, $"{Application.ExecutablePath},0");
            Set(of, Model, Id);
            of.Commit();
        }
        finally { Marshal.ReleaseComObject(of); }
    }

    public static void ClaimShortcut(string path)
    {
        if (SHGetPropertyStoreFromParsingName(path, IntPtr.Zero, 2 /* GPS_READWRITE */, ref store, out var of) != 0) return;
        try { Set(of, Model, Id); of.Commit(); }
        finally { Marshal.ReleaseComObject(of); }
    }
}
