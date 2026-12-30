using System;
using System.IO;
using System.Windows.Forms;
using Microsoft.Win32;

namespace KiboWebNote;

/** Whether the icon comes back by itself when Windows starts. KiboWeb looks here too (desktop/src/Note.cs). */
static class WithWindows
{
    const string Place = @"Software\Microsoft\Windows\CurrentVersion\Run", Name = "KiboWeb note";
    /** Says that it was set up once, so that a no is remembered. */
    static readonly string Told = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "KiboWeb", "note.txt");

    public static bool On
    {
        get { using var key = Registry.CurrentUser.OpenSubKey(Place); return key?.GetValue(Name) != null; }
        set
        {
            using var key = Registry.CurrentUser.CreateSubKey(Place);
            if (value) key.SetValue(Name, $"\"{Application.ExecutablePath}\" --quiet");
            else key.DeleteValue(Name, false);
        }
    }

    /** On from the start, and right again after KiboWeb's folder was moved. */
    public static void FirstTime()
    {
        try
        {
            var first = !File.Exists(Told);
            if (first || On) On = true;
            if (!first) return;
            Directory.CreateDirectory(Path.GetDirectoryName(Told)!);
            File.WriteAllText(Told, Application.ExecutablePath);
        }
        catch (Exception) { /* The note works all the same. */ }
    }
}
