using System;
using System.Runtime.InteropServices;
using System.Windows.Forms;

/// Tracks whether the console display is on (GUID_CONSOLE_DISPLAY_STATE), via a hidden message window.
class PowerWatcher : NativeWindow, IDisposable
{
    const int WM_POWERBROADCAST = 0x0218, PBT_POWERSETTINGCHANGE = 0x8013;
    static Guid ConsoleDisplayState = new Guid("6FE69556-704A-47A0-8F24-C28D936FDA47");

    [StructLayout(LayoutKind.Sequential)]
    struct PowerSetting { public Guid Setting; public int DataLength; public int Data; }

    readonly Action changed;
    IntPtr registration;

    public bool DisplayOn { get; private set; }

    public PowerWatcher(Action changed)
    {
        this.changed = changed;
        DisplayOn = true;
        CreateHandle(new CreateParams());
        registration = Native.RegisterPowerSettingNotification(Handle, ref ConsoleDisplayState, 0);
    }

    protected override void WndProc(ref Message m)
    {
        if (m.Msg == WM_POWERBROADCAST && m.WParam.ToInt32() == PBT_POWERSETTINGCHANGE && m.LParam != IntPtr.Zero)
        {
            var s = (PowerSetting)Marshal.PtrToStructure(m.LParam, typeof(PowerSetting));
            if (s.Setting == ConsoleDisplayState)
            {
                bool on = s.Data != 0;
                if (on != DisplayOn)
                {
                    DisplayOn = on;
                    Log.Write("display " + (on ? "on" : "off"));
                    changed();
                }
            }
        }
        base.WndProc(ref m);
    }

    public void Dispose()
    {
        if (registration != IntPtr.Zero) { Native.UnregisterPowerSettingNotification(registration); registration = IntPtr.Zero; }
        DestroyHandle();
    }
}
