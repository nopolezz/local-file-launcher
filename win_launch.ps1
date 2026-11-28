$ErrorActionPreference = 'Stop'
$mode = $env:LFL_MODE
$target = $env:LFL_TARGET

if ([string]::IsNullOrWhiteSpace($target) -or $target.StartsWith('\\') -or -not (Test-Path -LiteralPath $target)) {
    [Console]::Error.WriteLine("Target path not found or not allowed: $target")
    exit 2
}

$code = @"
using System;
using System.Runtime.InteropServices;

public static class WinShellLauncher {
    [DllImport("user32.dll")]
    public static extern bool AllowSetForegroundWindow(int dwProcessId);

    [DllImport("user32.dll")]
    public static extern bool SetForegroundWindow(IntPtr hWnd);

    [DllImport("user32.dll")]
    public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);

    [DllImport("user32.dll")]
    public static extern bool IsIconic(IntPtr hWnd);

    [DllImport("user32.dll")]
    public static extern IntPtr GetForegroundWindow();

    [DllImport("user32.dll")]
    public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

    [DllImport("kernel32.dll")]
    public static extern uint GetCurrentThreadId();

    [DllImport("user32.dll")]
    public static extern bool AttachThreadInput(uint idAttach, uint idAttachTo, bool fAttach);

    [DllImport("user32.dll")]
    public static extern bool BringWindowToTop(IntPtr hWnd);

    [DllImport("shell32.dll", CharSet = CharSet.Unicode)]
    public static extern IntPtr ShellExecuteW(
        IntPtr hwnd, string lpOperation, string lpFile, string lpParameters, string lpDirectory, int nShowCmd
    );

    public static void ForceForeground(IntPtr hWnd) {
        if (hWnd == IntPtr.Zero) return;
        if (IsIconic(hWnd)) ShowWindow(hWnd, 9);
        IntPtr fg = GetForegroundWindow();
        uint dummy;
        uint fgThread = (fg != IntPtr.Zero) ? GetWindowThreadProcessId(fg, out dummy) : 0;
        uint curThread = GetCurrentThreadId();
        uint targetThread = GetWindowThreadProcessId(hWnd, out dummy);
        if (fgThread != 0 && fgThread != curThread) AttachThreadInput(curThread, fgThread, true);
        if (targetThread != 0 && targetThread != curThread) AttachThreadInput(curThread, targetThread, true);
        BringWindowToTop(hWnd);
        SetForegroundWindow(hWnd);
        if (targetThread != 0 && targetThread != curThread) AttachThreadInput(curThread, targetThread, false);
        if (fgThread != 0 && fgThread != curThread) AttachThreadInput(curThread, fgThread, false);
    }

    public static int OpenDefault(string path, string workDir) {
        AllowSetForegroundWindow(-1);
        IntPtr res = ShellExecuteW(IntPtr.Zero, "open", path, null, workDir, 1);
        return (int)res.ToInt64();
    }
}
"@

Add-Type -TypeDefinition $code

function Focus-ExplorerWindow([string]$dirPath) {
    $normDir = $dirPath.TrimEnd('\').ToLowerInvariant()
    $shell = New-Object -ComObject Shell.Application
    for ($attempt = 0; $attempt -lt 10; $attempt++) {
        foreach ($win in @($shell.Windows())) {
            try {
                $loc = $win.LocationURL
                if ($loc -and $loc.StartsWith("file:///")) {
                    $u = ([System.Uri]$loc).LocalPath.TrimEnd('\').ToLowerInvariant()
                    if ($u -eq $normDir) {
                        $hwnd = [IntPtr][long]$win.HWND
                        [WinShellLauncher]::ForceForeground($hwnd)
                        return $true
                    }
                }
            } catch {}
        }
        Start-Sleep -Milliseconds 120
    }
    return $false
}

$isDir = Test-Path -LiteralPath $target -PathType Container

if ($mode -eq "open") {
    $workDir = if ($isDir) { $target } else { [System.IO.Path]::GetDirectoryName($target) }
    $rc = [WinShellLauncher]::OpenDefault($target, $workDir)
    if ($rc -le 32) {
        [Console]::Error.WriteLine("ShellExecuteW failed with code $rc")
        exit 3
    }
    if ($isDir) {
        [void](Focus-ExplorerWindow $target)
    }
    Write-Output "OK"
}
else {
    [Console]::Error.WriteLine("Unknown mode: $mode")
    exit 1
}
