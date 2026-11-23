using System;
using System.IO;
using System.Web.Script.Serialization;

static class Log
{
    public static readonly string DataDir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Iconscape");
    public static string FilePath { get { return Path.Combine(DataDir, "host.log"); } }

    public static void Write(string line)
    {
        try
        {
            Directory.CreateDirectory(DataDir);
            var info = new FileInfo(FilePath);
            if (info.Exists && info.Length > 1024 * 1024) info.Delete();
            File.AppendAllText(FilePath, DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss.fff") + "  " + line + Environment.NewLine);
        }
        catch (IOException) { }
        catch (UnauthorizedAccessException) { }
    }
}

class Settings
{
    public string Theme = "deep-space";
    public bool Autostart = false;

    static string FilePath { get { return Path.Combine(Log.DataDir, "settings.json"); } }

    public static Settings Load()
    {
        try
        {
            if (File.Exists(FilePath))
            {
                var s = new JavaScriptSerializer().Deserialize<Settings>(File.ReadAllText(FilePath));
                if (s != null && !string.IsNullOrEmpty(s.Theme)) return s;
            }
        }
        catch (Exception ex) { Log.Write("settings unreadable, using defaults: " + ex.Message); }
        return new Settings();
    }

    public void Save()
    {
        try
        {
            Directory.CreateDirectory(Log.DataDir);
            File.WriteAllText(FilePath, new JavaScriptSerializer().Serialize(this));
        }
        catch (Exception ex) { Log.Write("settings save failed: " + ex.Message); }
    }
}
