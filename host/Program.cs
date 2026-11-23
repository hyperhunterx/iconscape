using System;
using System.Threading;
using System.Windows.Forms;

static class Program
{
    [STAThread]
    static void Main(string[] args)
    {
        bool exit = Array.IndexOf(args, "--exit") >= 0;
        var exitEvent = new EventWaitHandle(false, EventResetMode.AutoReset, @"Local\Iconscape.Exit");
        var showEvent = new EventWaitHandle(false, EventResetMode.AutoReset, @"Local\Iconscape.Show");
        bool first;
        using (var mutex = new Mutex(true, @"Local\Iconscape.Singleton", out first))
        {
            if (!first)
            {
                (exit ? exitEvent : showEvent).Set();
                return;
            }
            if (exit) return;

            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Log.Write("start " + string.Join(" ", args));
            bool dev = Array.IndexOf(args, "--dev") >= 0;
            bool quiet = Array.IndexOf(args, "--autostart") >= 0;
            Application.Run(new TrayApp(Settings.Load(), dev, quiet, exitEvent, showEvent));
            GC.KeepAlive(mutex);
        }
    }
}
