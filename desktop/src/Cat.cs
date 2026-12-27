using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Globalization;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text.RegularExpressions;
using System.Windows.Forms;
using Timer = System.Windows.Forms.Timer;

namespace KiboWebDesktop;

/** KiboWeb's cat, hopping while KiboWeb starts. Drawn here from the shapes of app/icon.svg, so it is sharp at any size and has no background. */
sealed class Cat : Control
{
    [DllImport("user32.dll")] static extern bool SystemParametersInfo(int what, int size, out bool value, int how);
    /** Windows' own setting for animations: without them it sits still. */
    static bool Animations => !SystemParametersInfo(0x1042, 0, out var on, 0) || on;

    readonly Timer frame = new() { Interval = 15 };
    readonly Stopwatch clock = Stopwatch.StartNew();
    bool sad;

    public Cat()
    {
        SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.UserPaint | ControlStyles.ResizeRedraw, true);
        SetStyle(ControlStyles.Selectable, false);
        frame.Tick += (_, _) => Invalidate();
    }

    /** It hops while things go well, and sits with a sad face when they do not. */
    public bool Sad { set { sad = value; Move(); Invalidate(); } }
    protected override void OnVisibleChanged(EventArgs e) { base.OnVisibleChanged(e); Move(); }
    new void Move() => frame.Enabled = Visible && !sad && Animations;
    protected override void Dispose(bool all) { if (all) frame.Dispose(); base.Dispose(all); }

    protected override void OnPaint(PaintEventArgs e) => Draw(e.Graphics, ClientSize, frame.Enabled ? clock.Elapsed.TotalSeconds : null, sad);

    static Color Hex(string code) => ColorTranslator.FromHtml(code);
    static float Wave(double x) => (float)Math.Sin(x * 2 * Math.PI);
    /** 0 to 1 and back to 0 while x goes from `from` to `to`, and 0 outside. */
    static float Bump(double x, double from, double to) => x <= from || x >= to ? 0 : (float)Math.Sin((x - from) / (to - from) * Math.PI);

    /** `time` in seconds, or null for a cat that sits still. */
    public static void Draw(Graphics g, Size size, double? time, bool sad)
    {
        const double Hop = 1.3;
        var t = time ?? 0;
        var hop = time == null ? 0 : t % Hop / Hop;
        // Crouch, jump, land.
        var height = Bump(hop, .22, .66) * 24;
        var squash = Bump(hop, 0, .24) * .09f + Bump(hop, .64, .86) * .13f - Bump(hop, .22, .5) * .06f;
        var tilt = height / 24 * 5 * ((int)(t / Hop) % 2 == 0 ? 1 : -1);
        // The leaves follow late: up when it falls, down when it rises.
        var leaves = sad ? 24 : time == null ? 0 : Wave(t / Hop) * 4 - Bump(hop, .42, .72) * 20 + Bump(hop, .2, .42) * 12 + Bump(hop, .66, .9) * 12;
        var blink = time == null ? 0 : Math.Max(Bump(t % 3.4, 2.3, 2.6), Bump(t % 7.1, 5.0, 5.3));
        // The face turns a little to each side in turn. The eyes keep their place in it: moved alone, they stare.
        var turn = time == null ? 0 : (float)Math.Sin(t / 5.2 * 2 * Math.PI) * 2.5f;

        g.SmoothingMode = SmoothingMode.AntiAlias;
        g.PixelOffsetMode = PixelOffsetMode.HighQuality;
        // The drawing is 160 wide and 152 high, with room above to jump and below for the shadow.
        var scale = Math.Min(size.Width / 190f, size.Height / 194f);
        g.TranslateTransform(size.Width / 2f, size.Height - 10 * scale);
        g.ScaleTransform(scale, scale);
        using (var shade = new SolidBrush(Color.FromArgb((int)(46 - height), 0, 0, 0)))
        {
            var half = 52 * (1 + squash) - height * .8f;
            g.FillEllipse(shade, -half, -5, half * 2, 11);
        }
        // From here the feet are at 80, 152 of the drawing: it stretches and leans from there.
        g.TranslateTransform(0, -height);
        g.RotateTransform(tilt);
        g.ScaleTransform(1 + squash, 1 - squash);
        g.TranslateTransform(-80, -152);

        var whole = g.Save();
        g.TranslateTransform(82, 44);
        g.RotateTransform(tilt * -.8f);
        g.TranslateTransform(-82, -44);
        Line(g, "M80 44q-1-12 2-22", Hex("#23906C"), 6);
        Leaf(g, "M82 25C64 28 52 20 50 6c16-3 30 4 32 19z", -leaves);
        Leaf(g, "M82 25c2-15 15-22 32-18-1 14-14 22-32 18z", leaves);
        g.Restore(whole);

        // One ear twitches now and then.
        var twitch = time == null ? 0 : Bump(t % 2.9, 1.0, 1.12) + Bump(t % 2.9, 1.16, 1.28);
        Ear(g, "M17 84C12 62 14 42 21 34c5-5 26 5 38 15z", "M25 66c-2-11-1-19 2-22 5 0 14 5 20 10z", 38, height * -.25f - (sad ? 10 : 0));
        Ear(g, "M143 84c5-22 3-42-4-50-5-5-26 5-38 15z", "M135 66c2-11 1-19-2-22-5 0-14 5-20 10z", 122, height * .25f + twitch * 7 + (sad ? 10 : 0));

        using (var body = Shape("M80 40c44 0 70 22 70 58 0 34-28 54-70 54S10 132 10 98c0-36 26-58 70-58z"))
        using (var glow = new GraphicsPath())
        {
            using (var edge = new SolidBrush(Hex("#EE8413"))) g.FillPath(edge, body);
            glow.AddEllipse(68.8f - 126, 64.6f - 100.8f, 252, 201.6f);
            using var light = new PathGradientBrush(glow) { InterpolationColors = new ColorBlend { Colors = [Hex("#EE8413"), Hex("#FFAE2B"), Hex("#FFD67A")], Positions = [0, .5f, 1] } };
            g.FillPath(light, body);
        }
        var face = g.Save();
        g.TranslateTransform(turn, 0);
        Eye(g, 50, 52, blink, squash);
        Eye(g, 110, 108, blink, squash);
        Line(g, sad ? "M66 130q14-11 28 0" : "M66 122q14 13 28 0", Hex("#A3291F"), 5.5f);
        g.Restore(face);
        Line(g, "M44 58q12-7 26-8", Color.FromArgb(178, 255, 255, 255), 6);
    }

    static void Leaf(Graphics g, string shape, float turn)
    {
        var before = g.Save();
        g.TranslateTransform(82, 25);
        g.RotateTransform(turn);
        g.TranslateTransform(-82, -25);
        Fill(g, shape, "#5BD0A3", "#23906C", 45);
        g.Restore(before);
    }

    static void Ear(Graphics g, string outside, string inside, float x, float turn)
    {
        var before = g.Save();
        g.TranslateTransform(x, 70);
        g.RotateTransform(turn);
        g.TranslateTransform(-x, -70);
        Fill(g, outside, "#FFB63A", "#EE8413", 90);
        Fill(g, inside, "#F2643A", "#D9441F", 90);
        g.Restore(before);
    }

    static void Eye(Graphics g, float white, float dark, float blink, float squash)
    {
        var before = g.Save();
        // The body stretches, the eyes stay round.
        g.TranslateTransform(white, 95);
        g.ScaleTransform(1 / (1 + squash), 1 / (1 - squash));
        g.TranslateTransform(-white, -95);
        // Closed it is a smile.
        if (blink > .6f) Line(g, $"M{white - 14} 100q14-15 28 0", Hex("#5A2E1C"), 5.5f);
        else
        {
            void Dot(Brush brush, float x, float y, float rx, float ry) => g.FillEllipse(brush, x - rx, y - ry, rx * 2, ry * 2);
            Dot(Brushes.White, white, 95, 21, 23);
            using (var brown = new LinearGradientBrush(new RectangleF(0, 75, 160, 40), Hex("#5A2E1C"), Hex("#2A140C"), 90f)) Dot(brown, dark, 95, 16, 18.5f);
            Dot(Brushes.White, dark + 6, 87, 6, 6);
            Dot(Brushes.White, dark - 5, 103, 2.8f, 2.8f);
        }
        g.Restore(before);
    }

    static void Fill(Graphics g, string shape, string from, string to, float angle)
    {
        using var path = Shape(shape);
        var box = path.GetBounds();
        // A little larger, or its edge shows the other color.
        box.Inflate(1, 1);
        using var brush = new LinearGradientBrush(box, Hex(from), Hex(to), angle);
        g.FillPath(brush, path);
    }

    static void Line(Graphics g, string shape, Color color, float width)
    {
        using var path = Shape(shape);
        using var pen = new Pen(color, width) { StartCap = LineCap.Round, EndCap = LineCap.Round };
        g.DrawPath(pen, path);
    }

    /** The few path commands the logo uses: M, C, c, S, q and z. */
    static GraphicsPath Shape(string code)
    {
        var path = new GraphicsPath();
        PointF at = default, pull = default;
        foreach (Match part in Regex.Matches(code, "([MCcSqz])([^MCcSqz]*)"))
        {
            var command = part.Groups[1].Value[0];
            if (command == 'z') { path.CloseFigure(); continue; }
            var numbers = Regex.Matches(part.Groups[2].Value, @"-?\d*\.?\d+").Cast<Match>().Select((n) => float.Parse(n.Value, CultureInfo.InvariantCulture)).ToArray();
            var points = new List<PointF>();
            var each = command switch { 'M' => 1, 'C' or 'c' => 3, _ => 2 };
            for (var i = 0; i < numbers.Length; i += 2)
            {
                points.Add(char.IsLower(command) ? new PointF(at.X + numbers[i], at.Y + numbers[i + 1]) : new PointF(numbers[i], numbers[i + 1]));
                if (points.Count < each) continue;
                if (command == 'M') { at = pull = points[0]; points.Clear(); continue; }
                var end = points[each - 1];
                PointF Third(PointF control, PointF to) => new(to.X + (control.X - to.X) * 2 / 3, to.Y + (control.Y - to.Y) * 2 / 3);
                var one = command switch { 'q' => Third(points[0], at), 'S' => new PointF(2 * at.X - pull.X, 2 * at.Y - pull.Y), _ => points[0] };
                pull = command == 'q' ? Third(points[0], end) : points[each - 2];
                path.AddBezier(at, one, pull, end);
                at = end;
                points.Clear();
            }
        }
        return path;
    }
}
