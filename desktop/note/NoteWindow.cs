using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Windows.Forms;
using Microsoft.Win32;

namespace KiboWebNote;

/** One line to write a word in. Enter saves it and waits for the next one; Esc or a click elsewhere hides it. */
sealed class NoteWindow : Form
{
    public const string Keys = "Ctrl+Alt+K";
    /** As long as a card's word can be: MAX_TERM in lib/contract.ts. */
    const int Longest = 120;
    const string Help = "Enter saves it for KiboWeb.";

    readonly Label title = new() { Text = "Write a word", AutoSize = false, UseMnemonic = false, TextAlign = ContentAlignment.MiddleLeft };
    readonly Panel field = new();
    readonly TextBox box = new() { BorderStyle = BorderStyle.None, MaxLength = Longest, AccessibleName = "The word" };
    readonly Label status = new() { AutoSize = false, UseMnemonic = false, AutoEllipsis = true, TextAlign = ContentAlignment.MiddleLeft };
    readonly LinkLabel undo = new() { Text = "Undo", AutoSize = true, Visible = false, LinkBehavior = LinkBehavior.HoverUnderline };
    readonly Stopwatch hidden = Stopwatch.StartNew();
    string saved = "";
    Color ink, faint, strong, line, bad;

    /** False when another program has these keys. */
    public bool HasKeys { get; private set; }

    public NoteWindow()
    {
        AutoScaleMode = AutoScaleMode.None;
        FormBorderStyle = FormBorderStyle.None;
        StartPosition = FormStartPosition.Manual;
        ShowInTaskbar = false;
        TopMost = true;
        KeyPreview = true;
        Text = "KiboWeb note";
        field.Controls.Add(box);
        Controls.AddRange([field, title, status, undo]);
        field.Click += (_, _) => box.Focus();
        field.Paint += (_, e) => { using var pen = new Pen(line, S(1)); e.Graphics.DrawRectangle(pen, 0, 0, field.Width - 1, field.Height - 1); };
        undo.LinkClicked += (_, _) => TakeBack();
        Say(Help);
    }

    int S(int size) => (int)Math.Round(size * DeviceDpi / 96.0);

    /** Alt+Tab does not list it. */
    protected override CreateParams CreateParams { get { var with = base.CreateParams; with.ExStyle |= 0x80 /* WS_EX_TOOLWINDOW */; with.ClassStyle |= 0x20000 /* CS_DROPSHADOW */; return with; } }

    protected override void OnHandleCreated(EventArgs e)
    {
        base.OnHandleCreated(e);
        Native.Round(Handle);
        HasKeys = Native.RegisterHotKey(Handle, 1, 0x4003 /* Ctrl, Alt, once for each press */, (uint)System.Windows.Forms.Keys.K);
    }
    protected override void OnHandleDestroyed(EventArgs e) { Native.UnregisterHotKey(Handle, 1); base.OnHandleDestroyed(e); }
    protected override void WndProc(ref Message m) { if (m.Msg == Native.WM_HOTKEY) Toggle(); else base.WndProc(ref m); }
    protected override void OnDpiChanged(DpiChangedEventArgs e) { base.OnDpiChanged(e); Arrange(); }

    /** Windows may have changed between light and dark since the last time. */
    void Colour()
    {
        var dark = Registry.GetValue(@"HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize", "AppsUseLightTheme", 1) is 0;
        Color Of(string light, string night) => ColorTranslator.FromHtml(dark ? night : light);
        BackColor = Of("#F3F6F3", "#0F1613");
        ink = Of("#10211B", "#E7EFEA");
        faint = Of("#52625B", "#9DAFA6");
        strong = Of("#14513F", "#84D2AF");
        line = Of("#87968E", "#5E7067");
        bad = Of("#A32B1D", "#FF9C8D");
        title.ForeColor = box.ForeColor = ink;
        field.BackColor = box.BackColor = Of("#FFFFFF", "#18211D");
        status.ForeColor = faint;
        undo.LinkColor = undo.ActiveLinkColor = strong;
    }

    void Arrange()
    {
        ClientSize = new Size(S(340), S(128));
        title.Font = new Font("Segoe UI Semibold", S(15), GraphicsUnit.Pixel);
        title.SetBounds(S(16), S(10), S(308), S(24));
        field.SetBounds(S(16), S(40), S(308), S(44));
        box.Font = new Font("Segoe UI", S(17), GraphicsUnit.Pixel);
        box.SetBounds(S(12), (field.Height - box.PreferredHeight) / 2, field.Width - S(24), box.PreferredHeight);
        status.Font = undo.Font = new Font("Segoe UI", S(13), GraphicsUnit.Pixel);
        undo.Location = new Point(S(324) - undo.PreferredWidth, S(92) + (S(24) - undo.PreferredHeight) / 2);
        status.SetBounds(S(16), S(92), Room, S(24));
        var area = Screen.FromPoint(Cursor.Position).WorkingArea;
        Location = new Point(area.Right - Width - S(12), area.Bottom - Height - S(12));
    }

    public void Open()
    {
        if (!Visible) Say(Help);
        Colour();
        // Moving to a screen with another scale arranges it once more.
        Arrange();
        Show();
        Native.SetForegroundWindow(Handle);
        Activate();
        box.Focus();
        // Words that were not saved the last time are still there.
        box.SelectAll();
        Native.Hint(box.Handle, "serendipity");
    }

    /** A click on the icon takes the focus first, which hides the note: that click must not open it again. */
    public void Toggle()
    {
        if (Visible) Leave();
        else if (hidden.ElapsedMilliseconds > 300) Open();
    }

    new void Leave() { if (!Visible) return; Hide(); hidden.Restart(); }
    protected override void OnDeactivate(EventArgs e) { base.OnDeactivate(e); Leave(); }
    protected override void OnFormClosing(FormClosingEventArgs e) { if (e.CloseReason == CloseReason.UserClosing) { e.Cancel = true; Leave(); } base.OnFormClosing(e); }

    protected override void OnKeyDown(KeyEventArgs e)
    {
        if (e.KeyCode is not (System.Windows.Forms.Keys.Enter or System.Windows.Forms.Keys.Escape)) { base.OnKeyDown(e); return; }
        // Without this Windows makes a sound.
        e.Handled = e.SuppressKeyPress = true;
        if (e.KeyCode == System.Windows.Forms.Keys.Escape) Leave(); else Save();
    }

    bool canUndo;
    int Room => canUndo ? undo.Left - S(24) : S(308);
    void Say(string text, bool undoable = false, bool failed = false)
    {
        status.Text = text;
        status.ForeColor = failed ? bad : faint;
        canUndo = undoable;
        status.Width = Room;
        undo.Visible = canUndo;
    }

    void Save()
    {
        var word = box.Text.Trim();
        if (word == "") return;
        try { saved = Notes.Save(word); }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { Say($"Not saved. {e.Message}", failed: true); return; }
        box.Clear();
        Say($"“{word}” is saved.", undoable: true);
    }

    void TakeBack()
    {
        try { Say(Notes.TakeBack(saved) ? "Taken back." : "It is in KiboWeb already. Remove it there."); }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { Say($"Not taken back. {e.Message}", failed: true); }
        box.Focus();
    }
}
