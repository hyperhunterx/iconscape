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
    readonly Timer iconTimer;
    readonly bool dev;
    Rectangle screen;
    string theme, lastIcons = "";
    bool shuttingDown;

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
            core.Navigate(PageUrl(theme));
            iconTimer.Start();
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
        if (msg == null || !msg.Contains("\"ready\"")) return;
        lastIcons = "";
        PollIcons();
        OnPageReady();
    }

    protected virtual void OnPageReady() { }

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

    void Reattach()
    {
        screen = Screen.PrimaryScreen.Bounds;
        string mode;
        if (attach.Attach(Handle, screen, out mode))
        {
            Log.Write("reattached mode=" + mode + " screen=" + screen);
            lastIcons = "";
        }
    }

    /// Display settings changed: resize to the new primary screen and re-place under the icons.
    public void OnDisplayChanged()
    {
        if (shuttingDown || !IsHandleCreated) return;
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

    void Fail(string msg)
    {
        Log.Write(msg);
        MessageBox.Show(msg + "\n\nLog: " + Log.FilePath, "Iconscape", MessageBoxButtons.OK, MessageBoxIcon.Warning);
        Shutdown();
    }

    /// Clean exit: stop polling, tear down WebView, unparent so Explorer repaints the normal wallpaper.
    public void Shutdown()
    {
        if (shuttingDown) return;
        shuttingDown = true;
        iconTimer.Stop();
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
