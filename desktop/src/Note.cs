using System;
using System.Diagnostics;
using System.IO;
using System.Windows.Forms;
using Microsoft.Win32;

namespace KiboWebDesktop;

/** The quick note by the clock (desktop/note). It stays there after KiboWeb is closed. */
static class Note
{
    /** Not when “Open with Windows” was turned off there: then it is opened by hand. */
    public static void Start()
    {
        try
        {
            var program = Path.Combine(Path.GetDirectoryName(Application.ExecutablePath)!, "KiboWebNote.exe");
            if (!File.Exists(program)) return;
            using var key = Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Run");
            if (File.Exists(Path.Combine(Program.Kept, "note.txt")) && key?.GetValue("KiboWeb note") == null) return;
            using (Process.Start(new ProcessStartInfo(program, "--quiet") { UseShellExecute = false })) { }
        }
        catch (Exception) { /* KiboWeb opens all the same. */ }
    }
}
