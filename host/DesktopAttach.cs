using System;
using System.Drawing;
using System.Threading;

/// Places our window between the wallpaper and the desktop icons.
/// Win11 24H2+ ("raised desktop"): Progman holds SHELLDLL_DefView (icons) and a WorkerW (system wallpaper).
///   We become a layered child of Progman directly below DefView; the WorkerW is pushed to the bottom.
/// Older layout: icons live in a top-level WorkerW; we parent into the WorkerW that follows it.
class DesktopAttach : IDisposable
{
    IntPtr progman, defView, parent, zAnchor, self, hook;
    bool raised;
    Native.WinEventDelegate hookProc;

    static IntPtr FindClassicWorker()
    {
        IntPtr host = IntPtr.Zero;
        Native.EnumWindows(delegate(IntPtr h, IntPtr l)
        {
            if (Native.FindWindowEx(h, IntPtr.Zero, "SHELLDLL_DefView", null) != IntPtr.Zero) { host = h; return false; }
            return true;
        }, IntPtr.Zero);
        return host != IntPtr.Zero ? Native.FindWindowEx(IntPtr.Zero, host, "WorkerW", null) : IntPtr.Zero;
    }

    // Ask Explorer to create the wallpaper WorkerW (send once; 0xD,0 would destroy it again), wait ≤ 2 s.
    static void RequestWorkerW(IntPtr progman, Func<bool> ready)
    {
        IntPtr res;
        Native.SendMessageTimeout(progman, 0x052C, new IntPtr(0xD), new IntPtr(1), 0, 1000, out res);
        for (int i = 0; i < 20 && !ready(); i++) Thread.Sleep(100);
    }

    public bool Attach(IntPtr window, Rectangle screen, out string mode)
    {
        Unhook();
        self = window;
        mode = "none";
        progman = Native.FindWindow("Progman", null);
        if (progman == IntPtr.Zero) { Log.Write("Progman not found"); return false; }
        defView = Native.FindWindowEx(progman, IntPtr.Zero, "SHELLDLL_DefView", null);
        raised = defView != IntPtr.Zero;
        IntPtr insertAfter;

        if (raised)
        {
            IntPtr pm = progman;
            if (Native.FindWindowEx(pm, IntPtr.Zero, "WorkerW", null) == IntPtr.Zero)
                RequestWorkerW(pm, delegate { return Native.FindWindowEx(pm, IntPtr.Zero, "WorkerW", null) != IntPtr.Zero; });
            parent = progman; insertAfter = defView; zAnchor = defView;
            int ex = Native.GetWindowLong(self, Native.GWL_EXSTYLE);
            Native.SetWindowLong(self, Native.GWL_EXSTYLE, ex | Native.WS_EX_LAYERED);
            Native.SetLayeredWindowAttributes(self, 0, 255, Native.LWA_ALPHA);
            mode = "raised-layered";
        }
        else
        {
            IntPtr worker = FindClassicWorker();
            if (worker == IntPtr.Zero)
            {
                RequestWorkerW(progman, delegate { return FindClassicWorker() != IntPtr.Zero; });
                worker = FindClassicWorker();
            }
            if (worker == IntPtr.Zero) { Log.Write("WorkerW / SHELLDLL_DefView not found"); return false; }
            defView = IntPtr.Zero;
            parent = worker; insertAfter = IntPtr.Zero; zAnchor = IntPtr.Zero;
            mode = "classic-workerw";
        }

        int style = Native.GetWindowLong(self, Native.GWL_STYLE);
        style = (style & ~(Native.WS_POPUP | Native.WS_CAPTION | Native.WS_THICKFRAME)) | Native.WS_CHILD | Native.WS_VISIBLE;
        Native.SetWindowLong(self, Native.GWL_STYLE, style);
        Native.SetParent(self, parent);
        var pt = new Native.POINT { X = screen.X, Y = screen.Y };
        Native.ScreenToClient(parent, ref pt);
        Native.SetWindowPos(self, insertAfter, pt.X, pt.Y, screen.Width, screen.Height,
            Native.SWP_NOACTIVATE | Native.SWP_SHOWWINDOW | Native.SWP_FRAMECHANGED);
        EnsureZOrder();

        if (raised)
        {
            uint pid;
            Native.GetWindowThreadProcessId(progman, out pid);
            hookProc = delegate(IntPtr h, uint ev, IntPtr hwnd, int idObject, int idChild, uint thread, uint time)
            {
                if (idObject == 0) EnsureZOrder();
            };
            hook = Native.SetWinEventHook(0x8000, 0x8004, IntPtr.Zero, hookProc, pid, 0, 0);
        }
        return true;
    }

    /// Keep our window directly under the icons, and the system wallpaper WorkerW at the bottom.
    public void EnsureZOrder()
    {
        if (!raised || zAnchor == IntPtr.Zero || !Native.IsWindow(zAnchor) || !Native.IsWindow(self)) return;
        if (Native.GetWindow(zAnchor, Native.GW_HWNDNEXT) != self)
            Native.SetWindowPos(self, zAnchor, 0, 0, 0, 0, Native.SWP_NOMOVE | Native.SWP_NOSIZE | Native.SWP_NOACTIVATE);
        for (IntPtr w = Native.FindWindowEx(parent, IntPtr.Zero, "WorkerW", null); w != IntPtr.Zero;
             w = Native.FindWindowEx(parent, w, "WorkerW", null))
        {
            if (Native.GetWindow(w, Native.GW_HWNDNEXT) != IntPtr.Zero)
                Native.SetWindowPos(w, Native.HWND_BOTTOM, 0, 0, 0, 0, Native.SWP_NOMOVE | Native.SWP_NOSIZE | Native.SWP_NOACTIVATE);
        }
    }

    /// False after Explorer restarted (old handles gone) or the icon layer moved.
    public bool StillValid()
    {
        if (!Native.IsWindow(parent) || !Native.IsWindow(progman)) return false;
        if (Native.GetParent(self) != parent) return false;
        if (raised) return Native.IsWindow(defView) && Native.FindWindowEx(progman, IntPtr.Zero, "SHELLDLL_DefView", null) == defView;
        return true;
    }

    /// Unparent and let Explorer repaint its own wallpaper. Never touches wallpaper settings.
    public void Detach()
    {
        Unhook();
        IntPtr p = parent;
        if (self != IntPtr.Zero && Native.IsWindow(self)) Native.SetParent(self, IntPtr.Zero);
        if (p != IntPtr.Zero && Native.IsWindow(p)) Native.RedrawWindow(p, IntPtr.Zero, IntPtr.Zero, 0x1 | 0x4 | 0x80 | 0x100);
        parent = IntPtr.Zero;
    }

    void Unhook()
    {
        if (hook != IntPtr.Zero) { Native.UnhookWinEvent(hook); hook = IntPtr.Zero; }
    }

    public void Dispose() { Unhook(); }
}
