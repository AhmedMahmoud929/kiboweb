using System;
using System.IO;
using System.Windows.Forms;

namespace KiboWebDesktop;

static class StartMenu
{
    static readonly string Told = Path.Combine(Program.Kept, "start-menu.txt");
    /** The number changes when the shortcut has to be made again. */
    static readonly string Now = $"2 {Application.ExecutablePath}";

    /** Once for each place this program is in: a shortcut that was deleted on purpose does not come back. */
    public static void Add()
    {
        try
        {
            if (File.Exists(Told) && File.ReadAllText(Told) == Now) return;
            dynamic shell = Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell")!)!;
            var place = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), "KiboWeb.lnk");
            var link = shell.CreateShortcut(place);
            link.TargetPath = Application.ExecutablePath;
            link.WorkingDirectory = Path.GetDirectoryName(Application.ExecutablePath);
            link.Description = "Learn a language with your own words";
            link.Save();
            Taskbar.ClaimShortcut(place);
            File.WriteAllText(Told, Now);
        }
        catch (Exception) { /* KiboWeb opens all the same. */ }
    }
}
