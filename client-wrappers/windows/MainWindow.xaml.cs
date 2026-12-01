using System;
using System.ComponentModel;
using System.Diagnostics;
using System.IO;
using System.Windows;
using Microsoft.Web.WebView2.Core;
using Microsoft.Win32;

namespace SevenFriends;

/// <summary>
/// Shows the live web app on the main address, the same as server.url in frontend/capacitor.config.json (change both together).
/// The web app stays the one code base: deploy it and this window shows the new version, nothing to rebuild.
///
/// Closing the window does not end the app: it goes to the tray (the icon next to the clock) and keeps running, so a
/// new message still arrives as a Windows notification. Only "Quit" in the tray menu ends it. "Start with Windows"
/// (also in the tray menu, and a choice in the installer) starts it hidden when the person signs in.
/// </summary>
public partial class MainWindow : Window
{
    public const string WindowTitle = "Seven Friends";
    private const string AppUrl = "https://sevenfriends.io";
    private const string RunKey = @"Software\Microsoft\Windows\CurrentVersion\Run";
    private const string RunName = "SevenFriends";

    /// <summary>Pages that may open INSIDE the app (the app itself and the pages of the sign-in popup). Every other link opens in the browser.</summary>
    private static readonly string[] Inside = ["sevenfriends.io", "7friends.io", "accounts.google.com", "firebaseapp.com"];

    private readonly System.Windows.Forms.NotifyIcon _tray = new();
    private readonly bool _startHidden;
    private bool _quit;
    /// <summary>The notification last shown from the web app: a click on its toast tells the page, which opens the right conversation.</summary>
    private CoreWebView2Notification? _lastNotification;

    /// <summary>The alarm window of a poke while one rings (a second poke while it rings updates it; after it is closed the next poke makes a new one).</summary>
    private PokeWindow? _poke;

    /// <summary>"Open" on a poke: the window comes forward on that friend's page.</summary>
    private void OpenPage(string path)
    {
        ShowApp();
        GoTo(path);
    }

    /// <summary>Opens a page of the app: the running web app changes page itself (nothing is loaded again); a page that is not the app yet is loaded.</summary>
    private async void GoTo(string path)
    {
        var web = Web.CoreWebView2;
        if (web is null) return;
        var launch = System.Text.Json.JsonSerializer.Serialize(new { url = path, id = "" });
        var done = await web.ExecuteScriptAsync($"window.sfLaunch ? window.sfLaunch.open({System.Text.Json.JsonSerializer.Serialize(launch)}) : false");
        if (done != "true") web.Navigate(AppUrl + path);
    }

    /// <summary>Something shared with the app (the Windows share dialog) that the web view must open on, as soon as it is ready.</summary>
    private SharedContent? _shared;

    public MainWindow(bool startHidden, SharedContent? shared = null)
    {
        _startHidden = startHidden;
        _shared = shared;
        InitializeComponent();
        Title = WindowTitle;
        if (startHidden)
        {
            // never seen: out of the screen and see-through until it hides itself (a window must be shown once to start the web view)
            Opacity = 0;
            ShowInTaskbar = false;
            WindowStartupLocation = WindowStartupLocation.Manual;
            Left = Top = -32000;
        }
        SetUpTray();
        // the web view does not tell the page reliably that the window is put away or comes back: the page is told here (waiting.service.ts: what waits comes first)
        IsVisibleChanged += (_, _) => Tell(IsVisible ? "sf-resume" : "sf-pause"); // to the tray and back
        StateChanged += (_, _) => Tell(WindowState == WindowState.Minimized ? "sf-pause" : "sf-resume");
        Deactivated += (_, _) => Tell("sf-behind"); // another window is in use
        Activated += (_, _) => Tell("sf-front");
        Application.Current.SessionEnding += (_, _) => _quit = true; // Windows is shutting down
        Loaded += async (_, _) =>
        {
            await StartAsync();
            if (_startHidden) Hide();
        };
    }

    /// <summary>Sends an event to the web page (nothing happens before the web view is ready).</summary>
    private void Tell(string name) => _ = Web.CoreWebView2?.ExecuteScriptAsync($"window.dispatchEvent(new Event('{name}'))");

    // ------------------------------------------------------------------ the tray icon

    private void SetUpTray()
    {
        _tray.Icon = System.Drawing.Icon.ExtractAssociatedIcon(Environment.ProcessPath!);
        _tray.Text = WindowTitle;
        _tray.Visible = true;
        _tray.MouseClick += (_, e) =>
        {
            if (e.Button == System.Windows.Forms.MouseButtons.Left) ShowApp();
        };
        _tray.BalloonTipClicked += (_, _) =>
        {
            _lastNotification?.ReportClicked();
            ShowApp();
        };

        var menu = new System.Windows.Forms.ContextMenuStrip();
        menu.Items.Add("Open Seven Friends", null, (_, _) => ShowApp());
        var autostart = new System.Windows.Forms.ToolStripMenuItem("Start with Windows") { CheckOnClick = true, Checked = StartsWithWindows() };
        autostart.CheckedChanged += (_, _) => SetStartsWithWindows(autostart.Checked);
        menu.Items.Add(autostart);
        menu.Items.Add(new System.Windows.Forms.ToolStripSeparator());
        menu.Items.Add("Quit", null, (_, _) => Quit());
        _tray.ContextMenuStrip = menu;
    }

    private static bool StartsWithWindows()
    {
        using var key = Registry.CurrentUser.OpenSubKey(RunKey);
        return key?.GetValue(RunName) is not null;
    }

    private static void SetStartsWithWindows(bool on)
    {
        using var key = Registry.CurrentUser.CreateSubKey(RunKey);
        if (on) key.SetValue(RunName, $"\"{Environment.ProcessPath}\" --tray");
        else key.DeleteValue(RunName, throwOnMissingValue: false);
    }

    /// <summary>Brings the window forward (also from the tray, or when a second copy is started).</summary>
    public void ShowApp()
    {
        if (!IsVisible)
        {
            Opacity = 1;
            ShowInTaskbar = true;
            if (Left < -10000) // it was started hidden: put it in the middle of the screen
            {
                var area = SystemParameters.WorkArea;
                Left = area.Left + (area.Width - Width) / 2;
                Top = area.Top + (area.Height - Height) / 2;
            }
            Show();
        }
        if (WindowState == WindowState.Minimized) WindowState = WindowState.Normal;
        Activate();
    }

    /// <summary>
    /// Brings the window in front of the others, from the tray or from behind them: a new message or a poke arrived. Windows does not let a program take the front from the
    /// window that is in use unless it asks to be on top for a moment, so the window is made topmost and then normal again; it keeps its place in front.
    /// </summary>
    public void BringToFront()
    {
        ShowApp();
        Topmost = true;
        Topmost = false;
        Activate();
    }

    private void Quit()
    {
        _quit = true;
        _tray.Visible = false; // else the icon stays in the tray until the mouse passes it
        _tray.Dispose();
        Application.Current.Shutdown();
    }

    /// <summary>The close button: to the tray, the app keeps running. The first time, it says so.</summary>
    protected override void OnClosing(CancelEventArgs e)
    {
        if (_quit) return;
        e.Cancel = true;
        Hide();
        var told = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "SevenFriends", "tray-told");
        if (File.Exists(told)) return;
        _tray.ShowBalloonTip(5000, WindowTitle, "Seven Friends keeps running here, so you still get your messages. Right-click this icon to quit.", System.Windows.Forms.ToolTipIcon.Info);
        Directory.CreateDirectory(Path.GetDirectoryName(told)!);
        File.WriteAllText(told, "1");
    }

    // ------------------------------------------------------------------ the web app

    private static bool IsInside(string url)
    {
        if (!Uri.TryCreate(url, UriKind.Absolute, out var uri)) return false;
        if (uri.Scheme is "about" or "blob" or "data") return true;
        return uri.Scheme == Uri.UriSchemeHttps && Inside.Any(h => uri.Host == h || uri.Host.EndsWith("." + h));
    }

    /// <summary>A link that leaves the app: opened in the browser (or the mail / phone app). Nothing else is ever started.</summary>
    private static void OpenOutside(string url)
    {
        if (Uri.TryCreate(url, UriKind.Absolute, out var uri) && uri.Scheme is "http" or "https" or "mailto" or "tel")
            Process.Start(new ProcessStartInfo(uri.AbsoluteUri) { UseShellExecute = true });
    }

    private async Task StartAsync()
    {
        try
        {
            // the sign-in and the settings of the app are kept here, so the person stays signed in
            var data = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "SevenFriends", "WebView2");
            // thin round scrollbars that float over the page and show when the mouse moves (the Windows 11 look), not the old grey bar with arrow buttons
            var options = new CoreWebView2EnvironmentOptions { ScrollBarStyle = CoreWebView2ScrollbarStyle.FluentOverlay };
            await Web.EnsureCoreWebView2Async(await CoreWebView2Environment.CreateAsync(null, data, options));
        }
        catch (WebView2RuntimeNotFoundException)
        {
            MessageBox.Show("Seven Friends needs the Microsoft Edge WebView2 Runtime (it is part of Windows 11 and of Microsoft Edge).\n\nInstall it from https://go.microsoft.com/fwlink/p/?LinkId=2124703 and start the app again.",
                WindowTitle, MessageBoxButton.OK, MessageBoxImage.Information);
            Quit();
            return;
        }

        var web = Web.CoreWebView2;
        web.Settings.AreDevToolsEnabled = false;
        web.Settings.IsStatusBarEnabled = false;
        // the app looks the same here as on a phone: no zoom (Ctrl + wheel, pinch) and always 100%, so a zoom set once cannot make the texts bigger or smaller for good
        web.Settings.IsZoomControlEnabled = false;
        web.Settings.IsPinchZoomEnabled = false;
        Web.ZoomFactor = 1.0;
        // the web app tells the Windows app from the browser by this name (it then skips the welcome page, which is the install step)
        web.Settings.UserAgent += " SevenFriendsWindows/1.0";
        // the name of this computer, for the list of keys (device-name.ts reads it from the user agent)
        web.Settings.UserAgent += " SevenFriendsDevice/" + Uri.EscapeDataString(Environment.MachineName);

        // a popup (the sign-in) opens in a small window of the app; any other new window goes to the browser
        web.NewWindowRequested += (_, e) =>
        {
            if (IsInside(e.Uri)) return;
            e.Handled = true;
            OpenOutside(e.Uri);
        };
        // the main window never leaves the app
        web.NavigationStarting += (_, e) =>
        {
            if (IsInside(e.Uri)) return;
            e.Cancel = true;
            OpenOutside(e.Uri);
        };
        // the microphone (voice messages), the camera (photos, video), notifications and reading the clipboard (the "Paste" of an invitation): for the app's own pages only
        web.PermissionRequested += (_, e) =>
        {
            var ours = Uri.TryCreate(e.Uri, UriKind.Absolute, out var uri) && Inside.Take(3).Contains(uri.Host);
            e.State = ours && e.PermissionKind is CoreWebView2PermissionKind.Microphone or CoreWebView2PermissionKind.Camera or CoreWebView2PermissionKind.Notifications or CoreWebView2PermissionKind.ClipboardRead
                ? CoreWebView2PermissionState.Allow
                : CoreWebView2PermissionState.Deny;
        };
        // a notification of the web app (a new message, a friend request): shown by Windows from the tray icon, also while the window is hidden
        web.NotificationReceived += (_, e) =>
        {
            e.Handled = true;
            e.Notification.ReportShown();
            _lastNotification = e.Notification;
            if (e.Notification.Tag?.StartsWith("message-", StringComparison.Ordinal) == true) BringToFront(); // a new message (or a poke): the app comes to the front
            _tray.ShowBalloonTip(8000, e.Notification.Title, e.Notification.Body, System.Windows.Forms.ToolTipIcon.None);
        };

        // the web page tells the app about a poke (realtime.service.ts); the page keeps running while the window is hidden in the tray, so the alarm rings then too
        web.WebMessageReceived += (_, e) =>
        {
            try
            {
                if (!Uri.TryCreate(e.Source, UriKind.Absolute, out var from) || !Inside.Take(3).Contains(from.Host)) return; // only the app's own pages
                using var message = System.Text.Json.JsonDocument.Parse(e.WebMessageAsJson);
                var root = message.RootElement;
                var type = root.GetProperty("type").GetString();
                if (type == "pokeSeconds") // the Settings page: how long a poke rings
                {
                    PokeWindow.SetRingSeconds(root.GetProperty("seconds").GetInt32());
                    return;
                }
                if (type == "front") // a new message: the window comes to the front
                {
                    BringToFront();
                    return;
                }
                if (type != "poke") return;
                var url = root.TryGetProperty("url", out var u) ? u.GetString() ?? "/" : "/";
                if (!url.StartsWith('/') || url.StartsWith("//")) url = "/"; // only a page of the app
                BringToFront();
                if (_poke is null)
                {
                    // a window that was closed (Stop, Open, or the time ran out) cannot be shown again: a new one is made for the next poke
                    var window = new PokeWindow(OpenPage);
                    window.Closed += (_, _) => { if (ReferenceEquals(_poke, window)) _poke = null; };
                    _poke = window;
                }
                _poke.Ring(root.TryGetProperty("name", out var n) ? n.GetString() ?? "" : "", root.TryGetProperty("text", out var t) ? t.GetString() ?? "" : "", url);
            }
            catch (Exception error)
            {
                // a message that cannot be read, or an alarm that could not be shown, is not shown to the person; it is written to a file to look at
                try
                {
                    var folder = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "SevenFriends");
                    Directory.CreateDirectory(folder);
                    File.AppendAllText(Path.Combine(folder, "app.log"), $"{DateTime.Now:s} bridge message: {error}{Environment.NewLine}");
                }
                catch (Exception)
                {
                    // no log: nothing more to do
                }
            }
        };

        var first = _shared;
        _shared = null;
        web.Navigate(AppUrl + (first?.Path ?? ""));
    }

    /// <summary>Something was shared with the app while it runs: the window comes forward on the page where the person chooses the friend.</summary>
    public void OpenShared(SharedContent content)
    {
        ShowApp();
        if (Web.CoreWebView2 is null) _shared = content; // the web view is not ready yet: it opens on this as soon as it is
        else GoTo(content.Path);
    }
}
