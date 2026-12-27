using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;

namespace KiboWebDesktop;

static class Native
{
    delegate bool EachWindow(IntPtr window, IntPtr extra);
    [DllImport("user32.dll")] static extern bool EnumWindows(EachWindow each, IntPtr extra);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32.dll")] static extern bool IsWindow(IntPtr window);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr window);
    [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr window, int how);
    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr window);
    [DllImport("user32.dll")] static extern bool AllowSetForegroundWindow(int process);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window, out int process);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr window, StringBuilder name, int size);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr window, StringBuilder title, int size);
    [DllImport("dwmapi.dll")] static extern int DwmSetWindowAttribute(IntPtr window, int attribute, ref int value, int size);
    [DllImport("iphlpapi.dll")] static extern uint GetExtendedTcpTable(IntPtr table, ref int size, bool sorted, int family, int kind, uint reserved);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern IntPtr CreateJobObject(IntPtr security, string? name);
    [DllImport("kernel32.dll")] static extern bool SetInformationJobObject(IntPtr job, int kind, ref JobLimits limits, int size);
    [DllImport("kernel32.dll")] static extern bool AssignProcessToJobObject(IntPtr job, IntPtr process);
    [DllImport("kernel32.dll")] static extern bool TerminateJobObject(IntPtr job, uint code);
    [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr handle);

    /** JOBOBJECT_EXTENDED_LIMIT_INFORMATION */
    [StructLayout(LayoutKind.Sequential)]
    struct JobLimits
    {
        public long ProcessTime, JobTime;
        public uint Flags;
        public UIntPtr Smallest, Largest;
        public uint Processes;
        public UIntPtr Affinity;
        public uint Priority, Scheduling;
        public ulong Reads, Writes, Others, ReadBytes, WrittenBytes, OtherBytes;
        public UIntPtr ProcessMemory, JobMemory, PeakProcess, PeakJob;
    }

    /** Everything a process starts, held together. Windows ends all of it when this program ends, even by a crash. */
    public sealed class Family : IDisposable
    {
        IntPtr job = CreateJobObject(IntPtr.Zero, null);
        public Family() { var limits = new JobLimits { Flags = 0x2000 /* KILL_ON_JOB_CLOSE */ }; SetInformationJobObject(job, 9, ref limits, Marshal.SizeOf<JobLimits>()); }
        public void Add(Process process) => AssignProcessToJobObject(job, process.Handle);
        public void Dispose() { if (job == IntPtr.Zero) return; TerminateJobObject(job, 1); CloseHandle(job); job = IntPtr.Zero; }
    }

    /** The visible browser windows of one process. */
    public static List<IntPtr> WindowsOf(int process)
    {
        var found = new List<IntPtr>();
        EnumWindows((window, _) =>
        {
            GetWindowThreadProcessId(window, out var owner);
            if (owner != process || !IsWindowVisible(window)) return true;
            var name = new StringBuilder(64);
            GetClassName(window, name, name.Capacity);
            if (name.ToString() == "Chrome_WidgetWin_1") found.Add(window);
            return true;
        }, IntPtr.Zero);
        return found;
    }

    public static string TitleOf(IntPtr window)
    {
        var title = new StringBuilder(256);
        GetWindowText(window, title, title.Capacity);
        return title.ToString();
    }

    public static bool IsOpen(IntPtr window, int process)
    {
        if (!IsWindow(window)) return false;
        GetWindowThreadProcessId(window, out var owner);
        return owner == process;
    }

    public static void ToFront(IntPtr window)
    {
        if (IsIconic(window)) ShowWindow(window, 9 /* SW_RESTORE */);
        SetForegroundWindow(window);
    }
    public static void LetOthersToFront() => AllowSetForegroundWindow(-1);

    public static void DarkTitle(IntPtr window) { var on = 1; _ = DwmSetWindowAttribute(window, 20, ref on, sizeof(int)); }

    /** The process that listens on a port of 127.0.0.1 or of every address, or 0. */
    public static int ListenerOn(int port)
    {
        const int IPv4 = 2, Listeners = 3;
        var size = 0;
        GetExtendedTcpTable(IntPtr.Zero, ref size, false, IPv4, Listeners, 0);
        // A little more, for one that begins to listen in between.
        size += 1024;
        var table = Marshal.AllocHGlobal(size);
        try
        {
            if (GetExtendedTcpTable(table, ref size, false, IPv4, Listeners, 0) != 0) return 0;
            for (int i = 0, rows = Marshal.ReadInt32(table); i < rows; i++)
            {
                // Each row: state, address, port (in network order), two of the other side, process.
                var row = 4 + i * 24;
                if ((Marshal.ReadByte(table, row + 8) << 8 | Marshal.ReadByte(table, row + 9)) == port) return Marshal.ReadInt32(table, row + 20);
            }
            return 0;
        }
        finally { Marshal.FreeHGlobal(table); }
    }
}
