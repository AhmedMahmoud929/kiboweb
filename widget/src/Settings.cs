using System;
using System.Collections.Generic;
using System.IO;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Win32;

namespace KiboWebWidget;

/** What the widget remembers, in %LOCALAPPDATA%\KiboWeb widget. */
sealed class Settings
{
    public static readonly string Folder = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "KiboWeb widget");
    static readonly string File_ = Path.Combine(Folder, "settings.json");

    /** The corner of the window that stays in place when its height changes. */
    public int? Right { get; set; }
    public int? Top { get; set; }
    public bool OnTop { get; set; } = true;
    /** Turned off with "Stop KiboWeb": then it is not started again by itself. */
    public bool Stopped { get; set; }
    /** The server started from here, with the time it began: a number alone can belong to another program later. */
    public int ServerId { get; set; }
    public long ServerBegan { get; set; }
    [ScriptIgnore] public bool IsNew { get; private set; }

    public static Settings Load()
    {
        try { return new JavaScriptSerializer().Deserialize<Settings>(File.ReadAllText(File_)) ?? new Settings { IsNew = true }; }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException or ArgumentException or InvalidOperationException) { return new Settings { IsNew = !File.Exists(File_) }; }
    }

    public void Save()
    {
        try { Directory.CreateDirectory(Folder); File.WriteAllText(File_, new JavaScriptSerializer().Serialize(this)); }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { /* The next start uses the old ones. */ }
    }

    const string RunKey = @"Software\Microsoft\Windows\CurrentVersion\Run";
    const string RunName = "KiboWeb widget";
    static string Command => $"\"{Application.ExecutablePath}\"";

    /** Whether Windows opens the widget when he signs in. */
    public static bool WithWindows
    {
        get { using var key = Registry.CurrentUser.OpenSubKey(RunKey); return key?.GetValue(RunName) as string == Command; }
        set
        {
            using var key = Registry.CurrentUser.CreateSubKey(RunKey);
            if (value) key.SetValue(RunName, Command);
            else key.DeleteValue(RunName, false);
        }
    }

    /** So that the widget can be found and opened again from the Start menu. */
    public static void AddToStartMenu()
    {
        try
        {
            dynamic shell = Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell")!)!;
            var link = shell.CreateShortcut(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), "KiboWeb widget.lnk"));
            link.TargetPath = Application.ExecutablePath;
            link.WorkingDirectory = Path.GetDirectoryName(Application.ExecutablePath);
            link.Save();
        }
        catch (Exception) { /* Only a convenience. */ }
    }
}
