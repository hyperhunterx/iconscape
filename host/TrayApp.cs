using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Win32;

class TrayApp : ApplicationContext
{
    const string RunKey = @"Software\Microsoft\Windows\CurrentVersion\Run";
    const int MaxRestartTries = 60;

    readonly Settings settings;
    readonly bool dev;
    readonly NotifyIcon tray;
    readonly Control ui;
    readonly System.Windows.Forms.Timer restartTimer;
    readonly List<RegisteredWaitHandle> waits = new List<RegisteredWaitHandle>();
    WallpaperForm wall;
    bool manualPause, exiting;
    int restartTries;

    public TrayApp(Settings settings, bool dev, bool quiet, EventWaitHandle exitEvent, EventWaitHandle showEvent)
    {
        this.settings = settings;
        this.dev = dev;
        ui = new Control();
        ui.CreateControl();

        tray = new NotifyIcon();
        tray.Icon = CreateIcon();
        tray.Text = "Iconscape";
        tray.ContextMenuStrip = new ContextMenuStrip();
        tray.ContextMenuStrip.Opening += delegate { BuildMenu(); };
        tray.DoubleClick += delegate { TogglePause(); };
        tray.Visible = true;

        restartTimer = new System.Windows.Forms.Timer();
        restartTimer.Interval = 1000;
        restartTimer.Tick += delegate { restartTimer.Stop(); StartWallpaper(); };

        waits.Add(ThreadPool.RegisterWaitForSingleObject(exitEvent, delegate { ui.BeginInvoke(new Action(Exit)); }, null, -1, false));
        waits.Add(ThreadPool.RegisterWaitForSingleObject(showEvent, delegate { ui.BeginInvoke(new Action(ShowRunning)); }, null, -1, false));
        SystemEvents.DisplaySettingsChanged += OnDisplayChanged;

        StartWallpaper();
        if (!quiet) tray.ShowBalloonTip(3000, "Iconscape", "Deep Space is running behind your icons. Right-click the tray icon for options.", ToolTipIcon.Info);
    }

    void StartWallpaper()
    {
        if (exiting) return;
        if (IconReader.FindListView() == IntPtr.Zero)
        {
            if (++restartTries <= MaxRestartTries) { restartTimer.Start(); return; }
            Log.Write("desktop not available after " + MaxRestartTries + " tries");
            MessageBox.Show("Iconscape could not find the desktop icons. See " + Log.FilePath, "Iconscape");
            Exit();
            return;
        }
        restartTries = 0;
        string theme = WallpaperForm.ThemeExists(settings.Theme) ? settings.Theme : "deep-space";
        wall = new WallpaperForm(theme, dev);
        wall.ManualPause = manualPause;
        wall.Died += delegate { ui.BeginInvoke(new Action(ScheduleRestart)); };
        wall.Failed += delegate(string msg) { ui.BeginInvoke(new Action(ScheduleRestart)); };
        wall.Show();
    }

    void ScheduleRestart()
    {
        if (exiting) return;
        wall = null;
        Log.Write("recreating wallpaper window");
        if (++restartTries > MaxRestartTries) { Exit(); return; }
        restartTimer.Start();
    }

    void OnDisplayChanged(object sender, EventArgs e)
    {
        ui.BeginInvoke(new Action(delegate { if (wall != null) wall.OnDisplayChanged(); }));
    }

    void ShowRunning()
    {
        tray.ShowBalloonTip(3000, "Iconscape", "Iconscape is already running.", ToolTipIcon.Info);
    }

    void TogglePause()
    {
        manualPause = !manualPause;
        if (wall != null) wall.ManualPause = manualPause;
    }

    void BuildMenu()
    {
        var menu = tray.ContextMenuStrip;
        menu.Items.Clear();
        menu.Items.Add(manualPause ? "Resume" : "Pause", null, delegate { TogglePause(); });

        var themes = new ToolStripMenuItem("Theme");
        foreach (var t in ListThemes())
        {
            string id = t.Key;
            var item = new ToolStripMenuItem(t.Value, null, delegate { SelectTheme(id); });
            item.Checked = id == settings.Theme;
            themes.DropDownItems.Add(item);
        }
        menu.Items.Add(themes);
        menu.Items.Add("Reload", null, delegate { if (wall != null) wall.Reload(); });

        var auto = new ToolStripMenuItem("Start with Windows", null, delegate { SetAutostart(!AutostartEnabled()); });
        auto.Checked = AutostartEnabled();
        menu.Items.Add(auto);
        menu.Items.Add(new ToolStripSeparator());
        menu.Items.Add("Exit", null, delegate { Exit(); });
    }

    static List<KeyValuePair<string, string>> ListThemes()
    {
        var list = new List<KeyValuePair<string, string>>();
        string dir = Path.Combine(WallpaperForm.Root, "themes");
        if (!Directory.Exists(dir)) return list;
        foreach (string d in Directory.GetDirectories(dir))
        {
            string file = Path.Combine(d, "theme.json");
            if (!File.Exists(file)) continue;
            string id = Path.GetFileName(d), name = id;
            try
            {
                var json = new JavaScriptSerializer().Deserialize<Dictionary<string, object>>(File.ReadAllText(file));
                object n;
                if (json != null && json.TryGetValue("name", out n) && n is string) name = (string)n;
            }
            catch (Exception ex) { Log.Write("bad theme.json in " + id + ": " + ex.Message); }
            list.Add(new KeyValuePair<string, string>(id, name));
        }
        return list;
    }

    void SelectTheme(string id)
    {
        settings.Theme = id;
        settings.Save();
        if (wall != null) wall.Navigate(id);
    }

    static bool AutostartEnabled()
    {
        using (var key = Registry.CurrentUser.OpenSubKey(RunKey))
            return key != null && key.GetValue("Iconscape") != null;
    }

    void SetAutostart(bool on)
    {
        using (var key = Registry.CurrentUser.CreateSubKey(RunKey))
        {
            if (on) key.SetValue("Iconscape", "\"" + Application.ExecutablePath + "\" --autostart");
            else key.DeleteValue("Iconscape", false);
        }
        settings.Autostart = on;
        settings.Save();
        Log.Write("autostart " + on);
    }

    void Exit()
    {
        if (exiting) return;
        exiting = true;
        restartTimer.Stop();
        SystemEvents.DisplaySettingsChanged -= OnDisplayChanged;
        foreach (var w in waits) w.Unregister(null);
        if (wall != null) wall.Shutdown();
        tray.Visible = false;
        tray.Dispose();
        Log.Write("exit");
        ExitThread();
    }

    /// A small ringed planet, drawn at runtime so the project needs no icon file.
    static Icon CreateIcon()
    {
        using (var bmp = new Bitmap(32, 32))
        {
            using (var g = Graphics.FromImage(bmp))
            {
                g.SmoothingMode = SmoothingMode.AntiAlias;
                using (var ringBack = new Pen(Color.FromArgb(200, 255, 205, 140), 2.2f))
                    g.DrawArc(ringBack, 2, 12, 28, 9, 180, 180);
                using (var body = new LinearGradientBrush(new Rectangle(7, 5, 18, 18), Color.FromArgb(150, 120, 255), Color.FromArgb(40, 30, 110), 45f))
                    g.FillEllipse(body, 7, 5, 18, 18);
                using (var ring = new Pen(Color.FromArgb(255, 255, 215, 150), 2.2f))
                    g.DrawArc(ring, 2, 12, 28, 9, 0, 180);
            }
            IntPtr h = bmp.GetHicon();
            return (Icon)Icon.FromHandle(h).Clone();
        }
    }
}
