using System;
using System.ComponentModel;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Net.Http;
using System.Security.Cryptography;
using System.Text;
using System.Threading.Tasks;

namespace KiboWebDesktop;

/** Something to tell the learner. */
sealed class Trouble(string message) : Exception(message);

/** KiboWeb's server: building it when its code changed, starting and stopping it, without a terminal window. */
sealed class Server : IDisposable
{
    const int Port = 4600;
    public static readonly string Site = $"http://127.0.0.1:{Port}";
    public static readonly string Log = Path.Combine(Program.Kept, "server.log");
    static readonly string Built = Path.Combine(Program.Kept, "built.txt");
    static readonly TimeSpan Patience = TimeSpan.FromSeconds(60);
    static readonly HttpClient Web = new(new HttpClientHandler { UseProxy = false }) { Timeout = TimeSpan.FromSeconds(20) };

    Native.Family? family;
    StreamWriter? log;

    static async Task<bool> Answers()
    {
        try { return (await Web.GetStringAsync($"{Site}/api/widget")).StartsWith("{\"app\":\"kiboweb\""); }
        catch (Exception e) when (e is HttpRequestException or TaskCanceledException) { return false; }
    }

    /** `building` is called when the code changed and has to be built first. */
    public async Task Start(Action building)
    {
        // Already running, from a terminal for example: that one is used.
        if (Native.ListenerOn(Port) != 0)
        {
            if (await Answers()) return;
            throw new Trouble($"Another program is using port {Port}. Close it, then try again.");
        }
        if (!File.Exists(Path.Combine(Program.Folder, "package.json"))) throw new Trouble("KiboWeb’s files are not here. Keep this program in KiboWeb’s folder, in desktop\\app.");
        if (!Directory.Exists(Path.Combine(Program.Folder, "node_modules", "next"))) throw new Trouble("One step is left: run “npm install” in KiboWeb’s folder, then try again.");

        family = new Native.Family();
        log = new StreamWriter(new FileStream(Log, FileMode.Create, FileAccess.Write, FileShare.ReadWrite)) { AutoFlush = true };
        var ready = await Task.Run(Fingerprint) == Kept();
        if (!ready)
        {
            building();
            File.Delete(Built);
            using var build = Next("build");
            await Task.Run(build.WaitForExit);
            ready = build.ExitCode == 0;
            if (ready) File.WriteAllText(Built, await Task.Run(Fingerprint));
        }
        // Code that does not build may still run as in development, only slower.
        using var server = Next($"{(ready ? "start" : "dev")} -H 127.0.0.1 -p {Port}");
        for (var since = Stopwatch.StartNew(); since.Elapsed < Patience; await Task.Delay(200))
        {
            if (server.HasExited) throw new Trouble("KiboWeb’s server stopped while it was starting. The log says why.");
            if (await Answers()) return;
        }
        throw new Trouble("KiboWeb’s server is taking too long to start. The log may say why.");
    }

    static string Kept() => File.Exists(Built) ? File.ReadAllText(Built) : "";

    /** Changes with the code and with the build: any other build in between counts too. */
    static string Fingerprint()
    {
        var id = Path.Combine(Program.Folder, ".next", "BUILD_ID");
        if (!File.Exists(id)) return "no build";
        var root = new DirectoryInfo(Program.Folder);
        var files = new[] { "app", "components", "lib", "public" }.Select((name) => new DirectoryInfo(Path.Combine(root.FullName, name)))
            .Where((folder) => folder.Exists).SelectMany((folder) => folder.EnumerateFiles("*", SearchOption.AllDirectories))
            .Concat(root.EnumerateFiles().Where((file) => file.Extension is ".ts" or ".mjs" or ".json" && file.Name != "next-env.d.ts"));
        var list = files.Select((file) => $"{file.FullName}|{file.Length}|{file.LastWriteTimeUtc.Ticks}").OrderBy((line) => line, StringComparer.Ordinal);
        using var hash = SHA256.Create();
        return BitConverter.ToString(hash.ComputeHash(Encoding.UTF8.GetBytes(File.ReadAllText(id) + "\n" + string.Join("\n", list))));
    }

    Process Next(string command)
    {
        var process = new Process
        {
            StartInfo = new ProcessStartInfo("node.exe", $"node_modules/next/dist/bin/next {command}")
            {
                WorkingDirectory = Program.Folder, UseShellExecute = false, CreateNoWindow = true,
                RedirectStandardOutput = true, RedirectStandardError = true, StandardOutputEncoding = Encoding.UTF8, StandardErrorEncoding = Encoding.UTF8,
            },
        };
        DataReceivedEventHandler write = (_, line) => { if (line.Data != null && log is { } to) lock (to) try { to.WriteLine(line.Data); } catch (ObjectDisposedException) { /* Stopped. */ } };
        process.OutputDataReceived += write;
        process.ErrorDataReceived += write;
        try { process.Start(); }
        catch (Win32Exception) { throw new Trouble("Node.js was not found. Install it from nodejs.org, then try again."); }
        family!.Add(process);
        process.BeginOutputReadLine();
        process.BeginErrorReadLine();
        return process;
    }

    /** Stops the server, also one that was already running: closing KiboWeb closes all of it. */
    public async Task Stop()
    {
        if (family == null && await Answers() && Native.ListenerOn(Port) is var other and not 0)
        {
            using var kill = Process.Start(new ProcessStartInfo("taskkill.exe", $"/PID {other} /T /F") { UseShellExecute = false, CreateNoWindow = true });
            kill?.WaitForExit(5000);
        }
        Dispose();
    }

    /** Ends what was started from here. */
    public void Dispose()
    {
        family?.Dispose();
        family = null;
        if (log is { } open) lock (open) open.Dispose();
        log = null;
    }
}
