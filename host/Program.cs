using System;
using System.Windows.Forms;

static class Program
{
    [STAThread]
    static void Main(string[] args)
    {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        var settings = Settings.Load();
        bool dev = Array.IndexOf(args, "--dev") >= 0;
        string theme = WallpaperForm.ThemeExists(settings.Theme) ? settings.Theme : "deep-space";
        Application.Run(new WallpaperForm(theme, dev));
    }
}
