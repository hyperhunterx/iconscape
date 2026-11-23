using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

class WallpaperForm : Form
{
    public static readonly string Root = Path.GetFullPath(Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "..", ".."));

    readonly WebView2 web;
    readonly DesktopAttach attach = new DesktopAttach();
    readonly IconReader reader = new IconReader();
    readonly Timer iconTimer, fgTimer;
    readonly bool dev;
    Rectangle screen;
    string theme, lastIcons = "";
    bool shuttingDown, manualPause, systemPause, announcedReady;
    int lastPause = -1, reattachFailures;
    DateTime nextReattach = DateTime.MinValue;

    /// Raised once the theme page has loaded and said "ready": startup fully succeeded.
    public event Action Ready;
    /// Raised when the theme reports it cannot run at all (e.g. no WebGL2); retrying will not help.
    public event Action<string> Fatal;

    /// Raised when the window was destroyed by the system (e.g. Explorer restarted); the owner recreates it.
    public event Action Died;

    protected override bool ShowWithoutActivation { get { return true; } }

    protected override CreateParams CreateParams
    {
        get
        {
            var cp = base.CreateParams;
            cp.ExStyle |= Native.WS_EX_TOOLWINDOW | Native.WS_EX_NOACTIVATE;
            return cp;
        }
    }

    public WallpaperForm(string theme, bool dev)
    {
        this.theme = theme;
        this.dev = dev;
        FormBorderStyle = FormBorderStyle.None;
        ShowInTaskbar = false;
        StartPosition = FormStartPosition.Manual;
        screen = Screen.PrimaryScreen.Bounds;
        Bounds = new Rectangle(-32000, -32000, screen.Width, screen.Height);
        BackColor = Color.Black;
        Text = "IconscapeWallpaper";

        web = new WebView2();
        web.Dock = DockStyle.Fill;
        web.DefaultBackgroundColor = Color.Black;
        web.CreationProperties = new CoreWebView2CreationProperties();
        web.CreationProperties.UserDataFolder = Path.Combine(Log.DataDir, "WebView2");
        // Our window sits under the icon layer; stop Chromium from treating it as hidden and throttling it.
        web.CreationProperties.AdditionalBrowserArguments = "--disable-features=CalculateNativeWinOcclusion --disable-background-timer-throttling";
        Controls.Add(web);

        iconTimer = new Timer();
        iconTimer.Interval = 400;
        iconTimer.Tick += delegate { PollIcons(); };
        fgTimer = new Timer();
        fgTimer.Interval = 1000;
        fgTimer.Tick += delegate { PollForeground(); };
    }

    public bool ManualPause
    {
        get { return manualPause; }
        set { manualPause = value; PollForeground(); }
    }

    /// Screen off or session locked: nothing is visible, so stop rendering.
    public bool SystemPause
    {
        get { return systemPause; }
        set { systemPause = value; PollForeground(); }
    }

    static string PageUrl(string theme) { return "https://iconscape.local/themes/" + theme + "/index.html"; }

    public static bool ThemeExists(string theme)
    {
        return !string.IsNullOrEmpty(theme) && File.Exists(Path.Combine(Root, "themes", theme, "index.html"));
    }

    protected override async void OnShown(EventArgs e)
    {
        base.OnShown(e);
        try
        {
            string mode;
            if (!attach.Attach(Handle, screen, out mode)) { Fail("Could not find the desktop window layers."); return; }
            Log.Write("attached mode=" + mode + " screen=" + screen);
            await web.EnsureCoreWebView2Async(null);
            if (shuttingDown || IsDisposed) return;
            var core = web.CoreWebView2;
            core.SetVirtualHostNameToFolderMapping("iconscape.local", Root, CoreWebView2HostResourceAccessKind.Allow);
            core.Settings.AreDefaultContextMenusEnabled = false;
            core.Settings.AreBrowserAcceleratorKeysEnabled = false;
            core.Settings.AreDevToolsEnabled = dev;
            core.Settings.IsStatusBarEnabled = false;
            core.Settings.IsZoomControlEnabled = false;
            core.WebMessageReceived += OnWebMessage;
            core.ProcessFailed += OnProcessFailed;
            core.Navigate(PageUrl(theme));
            iconTimer.Start();
            fgTimer.Start();
            Log.Write("WebView2 ready " + core.Environment.BrowserVersionString + " root=" + Root);
        }
        catch (Exception ex)
        {
            if (shuttingDown || IsDisposed) return;
            Log.Write("startup failed: " + ex);
            Fail("Iconscape could not start: " + ex.Message);
        }
    }

    void OnWebMessage(object sender, CoreWebView2WebMessageReceivedEventArgs a)
    {
        string msg = null;
        try { msg = a.TryGetWebMessageAsString(); } catch (ArgumentException) { }
        if (msg == null) return;
        if (msg.Contains("\"t\":\"error\""))
        {
            Log.Write("theme error: " + msg);
            if (Fatal != null) Fatal(msg);
            return;
        }
        if (!msg.Contains("\"ready\"")) return;
        lastIcons = "";
        lastPause = -1;
        PollIcons();
        PollForeground();
        if (!announcedReady) { announcedReady = true; if (Ready != null) Ready(); }
    }

    /// Renderer crash/hang → reload the page; browser process gone → tear down so the owner recreates us.
    void OnProcessFailed(object sender, CoreWebView2ProcessFailedEventArgs a)
    {
        Log.Write("WebView2 process failed: " + a.ProcessFailedKind);
        if (a.ProcessFailedKind == CoreWebView2ProcessFailedKind.BrowserProcessExited)
        {
            BeginInvoke(new Action(delegate { Fail("browser process exited"); }));
            return;
        }
        if (a.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessExited
            || a.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessUnresponsive)
        {
            BeginInvoke(new Action(Reload));
        }
    }

    /// Pause when the user pauses, or when a maximised / full-screen window hides the desktop anyway.
    void PollForeground()
    {
        if (shuttingDown || web.CoreWebView2 == null) return;
        bool pause = manualPause || systemPause;
        string by = manualPause ? "manual" : systemPause ? "screen off / locked" : "";
        IntPtr fg = Native.GetForegroundWindow();
        int cloaked = 0;
        if (!pause && fg != IntPtr.Zero && fg != Handle && Native.IsWindowVisible(fg)
            && (Native.DwmGetWindowAttribute(fg, 14, out cloaked, 4) != 0 || cloaked == 0))
        {
            string c = Native.ClassOf(fg);
            if (c != "Progman" && c != "WorkerW" && c != "Shell_TrayWnd" && c != "Shell_SecondaryTrayWnd")
            {
                Native.RECT wr;
                Native.GetWindowRect(fg, out wr);
                bool covers = wr.Left <= screen.Left && wr.Top <= screen.Top && wr.Right >= screen.Right && wr.Bottom >= screen.Bottom;
                int cx = (wr.Left + wr.Right) / 2, cy = (wr.Top + wr.Bottom) / 2;
                if (screen.Contains(cx, cy) && (covers || Native.IsZoomed(fg))) { pause = true; by = c; }
            }
        }
        int p = pause ? 1 : 0;
        if (p == lastPause) return;
        lastPause = p;
        Post("{\"t\":\"pause\",\"v\":" + (pause ? "true" : "false") + "}");
        Log.Write("pause " + (pause ? "true" : "false") + (by == "" ? "" : " by " + by));
    }

    void PollIcons()
    {
        if (shuttingDown || web.CoreWebView2 == null) return;
        if (!attach.StillValid())
        {
            Log.Write("desktop layers changed (Explorer restarted?), reattaching");
            Reattach();
            return;
        }
        attach.EnsureZOrder();
        bool visible;
        List<Native.RECT> rects = reader.Read(out visible);
        if (rects == null) return;
        var sb = new StringBuilder("{\"t\":\"icons\",\"r\":[");
        for (int i = 0; i < rects.Count; i++)
        {
            Native.RECT r = rects[i];
            if (i > 0) sb.Append(',');
            sb.Append('[').Append(r.Left - screen.X).Append(',').Append(r.Top - screen.Y).Append(',')
              .Append(r.Right - screen.X).Append(',').Append(r.Bottom - screen.Y).Append(']');
        }
        sb.Append("]}");
        string json = sb.ToString();
        if (json == lastIcons) return;
        lastIcons = json;
        Post(json);
        Log.Write("icons " + rects.Count + " visible=" + visible);
    }

    /// Re-place under the icons. Waits until Explorer's icon layer exists, and backs off (2 s → 10 s) between failures
    /// so a half-started Explorer is not hammered from the UI thread.
    void Reattach()
    {
        if (DateTime.UtcNow < nextReattach) return;
        string mode;
        bool ok = IconReader.FindListView() != IntPtr.Zero && attach.Attach(Handle, screen = Screen.PrimaryScreen.Bounds, out mode);
        if (ok)
        {
            Log.Write("reattached screen=" + screen);
            reattachFailures = 0;
            lastIcons = "";
            return;
        }
        reattachFailures++;
        nextReattach = DateTime.UtcNow.AddSeconds(Math.Min(10, 2 * reattachFailures));
        if (reattachFailures == 1 || reattachFailures % 10 == 0) Log.Write("reattach waiting for desktop (attempt " + reattachFailures + ")");
    }

    /// Display settings changed: resize to the new primary screen and re-place under the icons.
    public void OnDisplayChanged()
    {
        if (shuttingDown || !IsHandleCreated) return;
        nextReattach = DateTime.MinValue;
        Reattach();
    }

    public void Post(string json)
    {
        if (web.CoreWebView2 == null) return;
        try { web.CoreWebView2.PostWebMessageAsString(json); }
        catch (InvalidOperationException ex) { Log.Write("post failed: " + ex.Message); }
        catch (COMException ex) { Log.Write("post failed: " + ex.Message); }
    }

    public void Navigate(string newTheme)
    {
        theme = newTheme;
        if (web.CoreWebView2 != null) web.CoreWebView2.Navigate(PageUrl(theme));
    }

    public void Reload()
    {
        if (web.CoreWebView2 != null) web.CoreWebView2.Reload();
    }

    /// Raised when startup failed; the owner decides whether to retry or tell the user.
    public event Action<string> Failed;

    void Fail(string msg)
    {
        Log.Write(msg);
        Shutdown();
        if (Failed != null) Failed(msg);
    }

    /// Clean exit: stop polling, tear down WebView, unparent so Explorer repaints the normal wallpaper.
    public void Shutdown()
    {
        if (shuttingDown) return;
        shuttingDown = true;
        iconTimer.Stop();
        fgTimer.Stop();
        reader.Dispose();
        try { web.Dispose(); } catch (Exception ex) { Log.Write("webview dispose: " + ex.Message); }
        if (IsHandleCreated) { attach.Detach(); Hide(); }
        attach.Dispose();
        Close();
    }

    public bool IsShuttingDown { get { return shuttingDown; } }

    protected override void OnHandleDestroyed(EventArgs e)
    {
        iconTimer.Stop();
        fgTimer.Stop();
        attach.Dispose();
        reader.Dispose();
        base.OnHandleDestroyed(e);
        if (!shuttingDown)
        {
            shuttingDown = true;
            Log.Write("wallpaper window destroyed by the system");
            if (Died != null) Died();
        }
    }
}
