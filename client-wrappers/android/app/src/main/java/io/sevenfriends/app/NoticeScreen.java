package io.sevenfriends.app;

import android.content.Intent;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.widget.LinearLayout;
import android.widget.TextView;

import androidx.activity.OnBackPressedCallback;
import androidx.appcompat.app.AppCompatActivity;

import org.json.JSONException;
import org.json.JSONObject;

/**
 * What happens when something opens a page of the app: a tapped notification, the Open button of a poke, a link of the website.
 *
 * A notification is DRAWN BY ANDROID AT ONCE, with the title and text of the push, while the web app loads behind it. The web app asks what was tapped
 * (window.SfLaunch, frontend/src/app/core/launch.ts), so it is loaded ONCE and goes to its notification page; a running app changes page without loading
 * anything. When that page shows everything that waits, it takes this screen away. The screen has no buttons: nothing is to be skipped.
 *
 * The page reaches this class as window.SfLaunch (take, shown). This class reaches the page as window.sfLaunch (open). A page that knows nothing
 * of this (an older version of the website) is sent to the address the old way once it has loaded.
 */
final class NoticeScreen {
    static final String NAME = "SfLaunch";

    /** The web app never showed it (no network): the screen goes after this long, so it is never in the way. */
    private static final long GIVE_UP_MS = 20_000;
    /** The same for the plain cover of a return to the app. */
    private static final long COVER_MS = 7_000;

    private final AppCompatActivity activity;
    private final WebView web;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final OnBackPressedCallback back;

    /** what was tapped and the page has not taken yet (JSON {url, id, title, body}); read by the page's thread, so volatile */
    private volatile String pending;
    /** the page of what was tapped (for a website that knows nothing of this screen) */
    private String url = "/";
    private View card;
    /** the screen is the plain cover: no notification on it */
    private boolean plain;

    private final Runnable giveUp = this::hide;

    NoticeScreen(AppCompatActivity activity, WebView web) {
        this.activity = activity;
        this.web = web;
        back = new OnBackPressedCallback(false) {
            @Override
            public void handleOnBackPressed() {
                hide();
            }
        };
        activity.getOnBackPressedDispatcher().addCallback(activity, back);
    }

    // ---- the page calls these

    /** What was tapped, once ("" = nothing). */
    @JavascriptInterface
    public String take() {
        String taken = pending;
        pending = null;
        return taken == null ? "" : taken;
    }

    /** The page shows it (or has nothing to show). */
    @JavascriptInterface
    public void shown() {
        main.post(this::hide);
    }

    // ---- MainActivity calls these

    /**
     * Something was tapped: `path` is the page, `intent` may carry the push (title, body, id). `start` = the app is just starting: the page is then
     * (re)loaded at `appUrl`, so it finds window.SfLaunch and asks.
     */
    void tapped(Intent intent, String path, boolean start, String appUrl) {
        url = path;
        final String title = intent.getStringExtra("title");
        final String body = intent.getStringExtra("body");
        final String json = json(path, intent.getStringExtra("id"), title, body);
        if (title != null && !title.isEmpty()) show(title, body);
        else hide();

        if (start) {
            load(json, appUrl);
            return;
        }
        web.evaluateJavascript("window.sfLaunch ? window.sfLaunch.open(" + JSONObject.quote(json) + ") : false", done -> {
            if (!"true".equals(done)) load(json, appUrl); // the page is not running yet (or knows nothing of this)
        });
    }

    private void load(String json, String appUrl) {
        pending = json;
        web.loadUrl(appUrl);
    }

    /** The page has loaded. When it did not ask for what was tapped it knows nothing of this (an older website): go there the old way. */
    void pageLoaded() {
        if (pending == null) return;
        main.postDelayed(() -> {
            if (pending == null) return;
            // only a page of the website that is completely there: its scripts have run by then
            web.evaluateJavascript("document.readyState === 'complete' && location.protocol === 'https:'", complete -> {
                if (pending == null || !"true".equals(complete)) return;
                pending = null;
                hide();
                web.evaluateJavascript("window.location.assign(" + JSONObject.quote(url) + ")", null);
            });
        }, 300);
    }

    private static String json(String path, String id, String title, String body) {
        try {
            return new JSONObject().put("url", path).put("id", id == null ? "" : id).put("title", title == null ? "" : title).put("body", body == null ? "" : body).toString();
        } catch (JSONException e) {
            return "";
        }
    }

    /** The app is put away: a plain screen over the web view, so the old page is never seen first. The web app takes it away (`shown`). */
    void cover() {
        if (card == null) show(null, null);
    }

    /** Back on the screen: from now the screen goes by itself if the page never takes it away. */
    void resumed() {
        if (card == null) return;
        main.removeCallbacks(giveUp);
        main.postDelayed(giveUp, plain ? COVER_MS : GIVE_UP_MS);
    }

    // ---- the screen

    private void hide() {
        main.removeCallbacks(giveUp);
        back.setEnabled(false);
        if (card == null) return;
        ViewGroup parent = (ViewGroup) card.getParent();
        if (parent != null) parent.removeView(card);
        card = null;
    }

    private int dp(float value) {
        return Math.round(value * activity.getResources().getDisplayMetrics().density);
    }

    private TextView text(String value, float sp, int colour, boolean bold) {
        TextView view = new TextView(activity);
        view.setText(value);
        view.setTextSize(sp);
        view.setTextColor(colour);
        if (bold) view.setTypeface(Typeface.DEFAULT_BOLD);
        view.setPadding(0, 0, 0, dp(8));
        return view;
    }

    /** Looks like the notification page of the web app (no header, white): the page that takes over is the same one to the eye. */
    private void show(String title, String body) {
        hide();
        ViewGroup content = activity.findViewById(android.R.id.content);
        if (content == null) return;

        LinearLayout screen = new LinearLayout(activity);
        screen.setOrientation(LinearLayout.VERTICAL);
        screen.setBackgroundColor(0xFFFFFFFF);
        screen.setClickable(true); // nothing under it is touched
        screen.setFitsSystemWindows(false);
        int status = activity.getResources().getIdentifier("status_bar_height", "dimen", "android");
        int top = status > 0 ? activity.getResources().getDimensionPixelSize(status) : 0;
        screen.setPadding(0, top + dp(6), 0, 0);

        LinearLayout box = new LinearLayout(activity);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(dp(16), dp(16), dp(16), dp(8));
        GradientDrawable white = new GradientDrawable();
        white.setColor(0xFFFFFFFF);
        white.setCornerRadius(dp(12));
        white.setStroke(dp(1), 0xFFE3E3E3);
        box.setBackground(white);
        if (title != null) box.addView(text(title, 18, 0xFF1F2430, true));
        if (body != null && !body.isEmpty()) box.addView(text(body, 16, 0xFF1F2430, false));
        LinearLayout.LayoutParams boxAt = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        boxAt.setMargins(dp(16), dp(16), dp(16), dp(16));
        if (title != null) screen.addView(box, boxAt);

        card = screen;
        plain = title == null;
        content.addView(screen, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        back.setEnabled(true);
        if (!plain) main.postDelayed(giveUp, GIVE_UP_MS); // the cover counts from the return (`resumed`)
    }
}
