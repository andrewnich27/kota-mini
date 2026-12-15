// Kota Mini untuk PC (Windows 10/11, 64-bit): jendela game sendiri memakai mesin WebView2 bawaan Windows.
// Game dimuat dari web dan nomor versinya harus sama dengan web (lihat rilis.js). Bangun ulang: pc/build.ps1
using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

[assembly: AssemblyTitle("Kota Mini")]
[assembly: AssemblyProduct("Kota Mini")]
[assembly: AssemblyDescription("Kota Mini - kota 3D hidup, main sendiri atau bareng teman")]
[assembly: AssemblyVersion("0.4.0.0")]
[assembly: AssemblyFileVersion("0.4.0.0")]

static class Program
{
    public const string Versi = "0.4";
    public const string Home = "https://kota-mini.vercel.app/main.html";
    public static readonly string Data = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "KotaMini");

    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
    [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int how);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);

    [STAThread]
    static void Main()
    {
        AppDomain.CurrentDomain.AssemblyResolve += FromResource; // pustaka WebView2 ada di dalam exe ini
        bool first;
        using (new Mutex(true, "KotaMini.PC", out first))
        {
            if (first) { Run(); return; }
            // sudah terbuka: munculkan jendela yang ada
            int me = Process.GetCurrentProcess().Id;
            foreach (Process p in Process.GetProcessesByName(Process.GetCurrentProcess().ProcessName))
                if (p.Id != me && p.MainWindowHandle != IntPtr.Zero)
                {
                    if (IsIconic(p.MainWindowHandle)) ShowWindow(p.MainWindowHandle, 9);
                    SetForegroundWindow(p.MainWindowHandle);
                }
        }
    }

    static void Run()
    {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        Application.Run(new GameWindow());
    }

    static Stream Resource(string name) { return Assembly.GetExecutingAssembly().GetManifestResourceStream(name); }

    static Assembly FromResource(object sender, ResolveEventArgs e)
    {
        using (Stream s = Resource(new AssemblyName(e.Name).Name + ".dll"))
        {
            if (s == null) return null;
            byte[] b = new byte[s.Length];
            int at = 0, n;
            while (at < b.Length && (n = s.Read(b, at, b.Length - at)) > 0) at += n;
            return Assembly.Load(b);
        }
    }

    // loader WebView2 harus berupa file asli, jadi disalin sekali ke folder data
    public static string LoaderFolder()
    {
        string dir = Path.Combine(Data, "mesin"), file = Path.Combine(dir, "WebView2Loader.dll");
        Directory.CreateDirectory(dir);
        using (Stream s = Resource("WebView2Loader.dll"))
        {
            if (!File.Exists(file) || new FileInfo(file).Length != s.Length)
                using (FileStream f = File.Create(file)) s.CopyTo(f);
        }
        return dir;
    }
}

sealed class GameWindow : Form
{
    readonly Label note = new Label();
    readonly string sizeFile = Path.Combine(Program.Data, "jendela.txt");
    WebView2 web;
    bool full, pamit; // pamit = simpanan terakhir sudah dititip ke akun cloud, jendela boleh ditutup
    FormWindowState before;
    Rectangle normal;

    public GameWindow()
    {
        Text = "Kota Mini";
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        BackColor = Color.FromArgb(25, 28, 72);
        MinimumSize = new Size(640, 400);
        StartPosition = FormStartPosition.CenterScreen;
        Rectangle area = Screen.PrimaryScreen.WorkingArea;
        ClientSize = new Size(Math.Min(1280, area.Width - 60), Math.Min(760, area.Height - 80));
        WindowState = FormWindowState.Maximized;
        try { if (File.Exists(sizeFile) && File.ReadAllText(sizeFile).Trim() == "normal") WindowState = FormWindowState.Normal; } catch (IOException) { }
        note.Dock = DockStyle.Fill;
        note.TextAlign = ContentAlignment.MiddleCenter;
        note.ForeColor = Color.White;
        note.Font = new Font("Segoe UI", 18f, FontStyle.Bold);
        note.Text = "Membuka Kota Mini\u2026";
        Controls.Add(note);
        Load += delegate { Begin(); };
        FormClosing += delegate(object o, FormClosingEventArgs e)
        {
            if (!pamit && e.CloseReason == CloseReason.UserClosing && web != null && web.CoreWebView2 != null)
            {
                // game mengirim simpanan ke cloud dulu; jendelanya disembunyikan dan paling lama ditunggu 2,5 detik
                pamit = e.Cancel = true;
                System.Windows.Forms.Timer batas = new System.Windows.Forms.Timer();
                batas.Interval = 2500;
                batas.Tick += delegate { batas.Stop(); Close(); };
                batas.Start();
                web.CoreWebView2.WebMessageReceived += delegate(object k, CoreWebView2WebMessageReceivedEventArgs m) { if (IsGame(m.Source) && m.WebMessageAsJson == "\"pamit\"") { batas.Stop(); Close(); } };
                Task<string> jalan = web.CoreWebView2.ExecuteScriptAsync("Promise.resolve(window.kotaPamit && window.kotaPamit()).catch(() => 0).then(() => chrome.webview.postMessage('pamit')); 1");
                SimpanUkuran();
                Hide();
                return;
            }
            if (!pamit) SimpanUkuran();
        };
    }

    void SimpanUkuran()
    {
        try { Directory.CreateDirectory(Program.Data); File.WriteAllText(sizeFile, (full ? before : WindowState) == FormWindowState.Normal ? "normal" : "penuh"); } catch (IOException) { }
    }

    async void Begin()
    {
        try
        {
            CoreWebView2Environment.SetLoaderDllFolderPath(Program.LoaderFolder());
            CoreWebView2EnvironmentOptions options = new CoreWebView2EnvironmentOptions();
            options.AdditionalBrowserArguments = "--autoplay-policy=no-user-gesture-required"; // suara pemain lain langsung bunyi
            CoreWebView2Environment env = await CoreWebView2Environment.CreateAsync(null, Path.Combine(Program.Data, "simpanan"), options);
            web = new WebView2();
            web.Dock = DockStyle.Fill;
            web.DefaultBackgroundColor = BackColor;
            web.KeyDown += Keys_;
            Controls.Add(web);
            await web.EnsureCoreWebView2Async(env);
            CoreWebView2 core = web.CoreWebView2;
            CoreWebView2Settings s = core.Settings;
            s.UserAgent = s.UserAgent + " KotaMiniPC/" + Program.Versi; // game hanya mau jalan kalau nomor ini sama dengan versi web
            s.AreDevToolsEnabled = false;
            s.AreDefaultContextMenusEnabled = false;
            s.AreBrowserAcceleratorKeysEnabled = false;
            s.IsStatusBarEnabled = false;
            s.IsZoomControlEnabled = false;
            s.IsPinchZoomEnabled = false;
            s.IsGeneralAutofillEnabled = false;
            s.IsPasswordAutosaveEnabled = false;
            core.PermissionRequested += delegate(object o, CoreWebView2PermissionRequestedEventArgs e)
            {
                // mic langsung boleh, tapi hanya untuk game ini; izin lain ditolak
                e.State = IsGame(e.Uri) && e.PermissionKind == CoreWebView2PermissionKind.Microphone ? CoreWebView2PermissionState.Allow : CoreWebView2PermissionState.Deny;
                e.Handled = true;
            };
            core.NewWindowRequested += delegate(object o, CoreWebView2NewWindowRequestedEventArgs e) { e.Handled = true; Outside(e.Uri); };
            core.NavigationStarting += delegate(object o, CoreWebView2NavigationStartingEventArgs e)
            {
                if (IsGame(e.Uri) || e.Uri.StartsWith("data:") || e.Uri.StartsWith("about:")) return;
                e.Cancel = true;
                Outside(e.Uri);
            };
            core.NavigationCompleted += delegate(object o, CoreWebView2NavigationCompletedEventArgs e)
            {
                if (!e.IsSuccess && e.WebErrorStatus != CoreWebView2WebErrorStatus.OperationCanceled) { core.NavigateToString(Offline); }
                web.Visible = true;
                web.BringToFront();
                web.Focus();
            };
            core.DownloadStarting += delegate(object o, CoreWebView2DownloadStartingEventArgs e)
            {
                // foto game masuk ke Gambar\Kota Mini, cadangan simpanan ke Dokumen\Kota Mini; jenis lain tidak disimpan di sini
                string name = Path.GetFileName(e.ResultFilePath), ext = Path.GetExtension(name).ToLowerInvariant();
                if (ext != ".jpg" && ext != ".json") { e.Cancel = true; if (IsGame(e.DownloadOperation.Uri)) Outside(e.DownloadOperation.Uri); return; } // aplikasi baru diunduh lewat browser
                try
                {
                    string dir = Path.Combine(Environment.GetFolderPath(ext == ".jpg" ? Environment.SpecialFolder.MyPictures : Environment.SpecialFolder.MyDocuments), "Kota Mini");
                    Directory.CreateDirectory(dir);
                    string file = Path.Combine(dir, name);
                    for (int i = 2; File.Exists(file); i++) file = Path.Combine(dir, Path.GetFileNameWithoutExtension(name) + "-" + i + ext);
                    e.ResultFilePath = file;
                    e.Handled = true; // tanpa kotak unduhan
                }
                catch (IOException) { }
                catch (UnauthorizedAccessException) { }
            };
            core.ContainsFullScreenElementChanged += delegate { if (core.ContainsFullScreenElement != full) ToggleFull(); };
            core.ProcessFailed += delegate(object o, CoreWebView2ProcessFailedEventArgs e)
            {
                if (e.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessExited) core.Reload();
            };
            core.Navigate(Program.Home);
        }
        catch (WebView2RuntimeNotFoundException)
        {
            note.Text = "Komponen Microsoft Edge WebView2 belum ada di PC ini.";
            if (MessageBox.Show(this, "Kota Mini butuh Microsoft Edge WebView2 (gratis, dari Microsoft).\n\nBuka halaman unduhnya sekarang?", "Kota Mini", MessageBoxButtons.YesNo, MessageBoxIcon.Information) == DialogResult.Yes)
                Outside("https://go.microsoft.com/fwlink/p/?LinkId=2124703");
        }
        catch (Exception x)
        {
            note.Text = "Kota Mini tidak bisa dibuka.\n" + x.Message;
        }
    }

    static bool IsGame(string uri)
    {
        Uri u;
        return Uri.TryCreate(uri, UriKind.Absolute, out u) && u.Scheme == "https" && u.Host == new Uri(Program.Home).Host;
    }

    static void Outside(string uri)
    {
        Uri u;
        if (!Uri.TryCreate(uri, UriKind.Absolute, out u) || u.Scheme != "https") return;
        try { Process.Start(new ProcessStartInfo(u.AbsoluteUri) { UseShellExecute = true }); } catch (System.ComponentModel.Win32Exception) { }
    }

    void Keys_(object sender, KeyEventArgs e)
    {
        if (e.KeyCode == Keys.F11 || (e.Alt && e.KeyCode == Keys.Enter)) { e.Handled = true; ToggleFull(); }
    }

    void ToggleFull()
    {
        SuspendLayout();
        if (!full)
        {
            before = WindowState;
            normal = WindowState == FormWindowState.Normal ? Bounds : RestoreBounds;
            WindowState = FormWindowState.Normal;
            FormBorderStyle = FormBorderStyle.None;
            Bounds = Screen.FromControl(this).Bounds;
        }
        else
        {
            FormBorderStyle = FormBorderStyle.Sizable;
            Bounds = normal;
            WindowState = before;
        }
        full = !full;
        ResumeLayout();
    }

    const string Offline = "<!doctype html><meta charset=utf-8><body style='margin:0;height:100vh;display:grid;place-content:center;text-align:center;gap:14px;background:linear-gradient(#191c48,#8a76f0);color:#fff;font:700 20px Segoe UI'><div>Kota Mini belum bisa dimuat.<br><small>Cek internet kamu, lalu coba lagi.</small></div><a href='" + Program.Home + "' style='background:#fff;color:#6d28d9;padding:12px 26px;border-radius:14px;text-decoration:none'>Coba lagi</a>";
}
