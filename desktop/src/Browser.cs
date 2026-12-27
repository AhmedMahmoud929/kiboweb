using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Management;
using System.Threading.Tasks;
using Microsoft.Win32;

namespace KiboWebDesktop;

/** KiboWeb's window: Edge, or Chrome where there is no Edge, without tabs and address bar. Only their own programs turn speech into text, a web view inside this one does not. */
sealed class Browser
{
    /** Its own profile: in the everyday one the window would belong to a browser that is already open, and closing it could not be noticed. */
    static string ProfileOf(string program) => Path.Combine(Program.Kept, "window-" + Path.GetFileNameWithoutExtension(program));
    string profile = "";
    IntPtr window;
    int process;
    /** Windows left from last time, such as a page opened from KiboWeb. */
    List<IntPtr> before = [];

    /** The browser may show a passing window first: when the one we watch goes, another one with KiboWeb takes its place. */
    public bool IsOpen
    {
        get
        {
            if (Native.IsOpen(window, process)) return true;
            window = New().FirstOrDefault((one) => Native.TitleOf(one).Contains("KiboWeb"));
            return window != IntPtr.Zero;
        }
    }
    IEnumerable<IntPtr> New() => Native.WindowsOf(process).Except(before);
    public void Claim() => Taskbar.Claim(window);
    public void ToFront() => Native.ToFront(window);

    static string? Find(string exe, params string[] places)
    {
        foreach (var root in new[] { Registry.CurrentUser, Registry.LocalMachine })
        {
            using var key = root.OpenSubKey($@"Software\Microsoft\Windows\CurrentVersion\App Paths\{exe}");
            if (key?.GetValue(null) is string path && File.Exists(path.Trim('"'))) return path.Trim('"');
        }
        return places.Select(Environment.ExpandEnvironmentVariables).FirstOrDefault(File.Exists);
    }

    /** Opens the window and waits until it is there. */
    public async Task Open()
    {
        // Edge first: it takes less memory than Chrome.
        var program = Find("msedge.exe", @"%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe", @"%ProgramFiles%\Microsoft\Edge\Application\msedge.exe")
            ?? Find("chrome.exe", @"%ProgramFiles%\Google\Chrome\Application\chrome.exe", @"%LocalAppData%\Google\Chrome\Application\chrome.exe")
            ?? throw new Trouble("KiboWeb opens in Edge or Chrome, and neither was found.");
        profile = ProfileOf(program);
        // Later the browser itself remembers the size.
        var size = Directory.Exists(profile) ? "" : " --window-size=1280,860";
        before = await Task.Run(Running) is var old and not 0 ? Native.WindowsOf(old) : [];
        // Only KiboWeb: Edge would sign in by itself and bring the account's extensions and bookmarks.
        using (Process.Start(new ProcessStartInfo(program, $"--app={Server.Site}/ --user-data-dir=\"{profile}\" --no-first-run --no-default-browser-check --disable-background-mode --disable-sync --disable-extensions --disable-features=msImplicitSignin{size}") { UseShellExecute = false })) { }
        for (var since = Stopwatch.StartNew(); since.Elapsed < TimeSpan.FromSeconds(30); await Task.Delay(200))
        {
            process = await Task.Run(Running);
            window = process == 0 ? IntPtr.Zero : New().FirstOrDefault((one) => Native.TitleOf(one) != "");
            if (window != IntPtr.Zero) return;
        }
        throw new Trouble($"The browser window did not open. You can open {Server.Site} yourself while this window is here.");
    }

    /** The main process of the browser with our profile, or 0. */
    int Running()
    {
        using var search = new ManagementObjectSearcher("SELECT ProcessId, CommandLine FROM Win32_Process WHERE Name = 'chrome.exe' OR Name = 'msedge.exe'");
        using var all = search.Get();
        foreach (ManagementObject one in all)
            using (one)
                if (one["CommandLine"] is string line && line.IndexOf(profile, StringComparison.OrdinalIgnoreCase) >= 0 && !line.Contains("--type=")) return Convert.ToInt32(one["ProcessId"]);
        return 0;
    }
}
