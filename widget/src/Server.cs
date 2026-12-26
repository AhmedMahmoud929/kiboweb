using System;
using System.ComponentModel;
using System.Diagnostics;
using System.IO;
using System.Net.Http;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace KiboWebWidget;

/** KiboWeb itself: whether it runs, and starting and stopping it without a terminal window. */
sealed class Server(Settings settings)
{
    public const string Site = "http://127.0.0.1:4600";
    static readonly HttpClient Web = new(new HttpClientHandler { UseProxy = false }) { Timeout = TimeSpan.FromSeconds(20) };

    /** This program is in <KiboWeb>\widget\app. */
    public static readonly string Folder = Path.GetFullPath(Path.Combine(Path.GetDirectoryName(Application.ExecutablePath)!, "..", ".."));
    public static readonly string Log = Path.Combine(Settings.Folder, "start.log");

    public async Task<bool> Answers()
    {
        try { return (await Web.GetStringAsync($"{Site}/api/widget")).StartsWith("{\"app\":\"kiboweb\""); }
        catch (Exception e) when (e is HttpRequestException or TaskCanceledException) { return false; }
    }

    /** The one started from here, if it still runs. */
    Process? Mine()
    {
        if (settings.ServerId == 0) return null;
        try
        {
            var found = Process.GetProcessById(settings.ServerId);
            return !found.HasExited && found.StartTime.Ticks == settings.ServerBegan ? found : null;
        }
        catch (Exception e) when (e is ArgumentException or InvalidOperationException or Win32Exception) { return null; }
    }
    public bool IsMine { get { using var p = Mine(); return p != null; } }

    public bool Start()
    {
        if (IsMine) return true;
        if (!File.Exists(Path.Combine(Folder, "package.json"))) return false;
        Directory.CreateDirectory(Settings.Folder);
        try
        {
            using var started = Process.Start(new ProcessStartInfo("cmd.exe", $"/d /s /c \"npm run dev > \"{Log}\" 2>&1\"") { WorkingDirectory = Folder, UseShellExecute = false, CreateNoWindow = true });
            if (started == null) return false;
            settings.ServerId = started.Id;
            settings.ServerBegan = started.StartTime.Ticks;
            settings.Save();
            return true;
        }
        catch (Exception e) when (e is Win32Exception or InvalidOperationException) { return false; }
    }

    /** Stops the one started from here with everything it started. One from a terminal is left alone. */
    public void Stop()
    {
        using var mine = Mine();
        if (mine == null) return;
        using var kill = Process.Start(new ProcessStartInfo("taskkill.exe", $"/PID {mine.Id} /T /F") { UseShellExecute = false, CreateNoWindow = true });
        kill?.WaitForExit(5000);
        settings.ServerId = 0;
        settings.Save();
    }
}
