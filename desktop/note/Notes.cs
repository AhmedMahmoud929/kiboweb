using System;
using System.IO;

namespace KiboWebNote;

/** Leaves each word as a small text file. KiboWeb collects them, now or when it is opened again (lib/notes.ts). */
static class Notes
{
    static readonly string Folder = Path.Combine(Environment.GetEnvironmentVariable("KIBOWEB_DATA") is { Length: > 0 } data ? data : Path.Combine(Program.Folder, "data"), "notes");

    /** Returns its file. */
    public static string Save(string word)
    {
        Directory.CreateDirectory(Folder);
        var file = Path.Combine(Folder, $"{DateTime.Now:yyyyMMdd-HHmmss-fff}.txt");
        // KiboWeb must not see it half written.
        File.WriteAllText(file + ".new", word);
        File.Move(file + ".new", file);
        return file;
    }

    /** False when KiboWeb has it already. */
    public static bool TakeBack(string file)
    {
        if (!File.Exists(file)) return false;
        File.Delete(file);
        return true;
    }
}
