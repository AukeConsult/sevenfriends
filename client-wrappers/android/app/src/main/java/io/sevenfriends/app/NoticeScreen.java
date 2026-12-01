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
import android.widget.Button;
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
 * (window.SfLaunch, frontend/src/app/core/launch.ts), so it is loaded ONCE and goes there itself; a running app changes page without loading anything.
 * For a new message the web app shows the message itself and takes this screen away; otherwise the person chooses Open or Home.
 *
 * The page reaches this class as window.SfLaunch (take, ready, shown). This class reaches the page as window.sfLaunch (open, go). A page that knows nothing
 * of this (an older version of the website) is sent to the address the old way once it has loaded.
 */
final class NoticeScreen {
    static final String NAME = "SfLaunch";

    /** The web app never came (no network): the screen goes after this long, so it is never in the way. */
    private static final long GIVE_UP_MS = 20_000;

    private final AppCompatActivity activity;
    private final WebView web;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final OnBackPressedCallback back;

    /** what was tapped and the page has not taken yet (JSON {url, id}); read by the page's thread, so volatile */
    private volatile String pending;
    /** the page of what was tapped */
    private String url = "/";
    /** the page says it can be told where to go */
    private boolean ready;
    /** a button was pressed before that */
    private String wanted;
    private View card;
    private Button open;
    private Button home;

    private final Runnable giveUp = () -> {
        if (!ready) hide();
    };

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

    @JavascriptInterface
    public void ready() {
        main.post(() -> {
            ready = true;
            if (wanted != null) go(wanted);
        });
    }

    /** What was tapped is on the page. */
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
        wanted = null;
        final String json = json(path, intent.getStringExtra("id"));
        final String title = intent.getStringExtra("title");
        if (title != null && !title.isEmpty()) show(title, intent.getStringExtra("body"));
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
        ready = false;
        web.loadUrl(appUrl);
    }

    /** A page starts to load (a new version, a reload): it cannot be told anything until it says so again. */
    void pageStarted() {
        ready = false;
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
                final String path = wanted != null ? wanted : url;
                hide();
                web.evaluateJavascript("window.location.assign(" + JSONObject.quote(path) + ")", null);
            });
        }, 300);
    }

    private static String json(String path, String id) {
        try {
            return new JSONObject().put("url", path).put("id", id == null ? "" : id).toString();
        } catch (JSONException e) {
            return "";
        }
    }

    // ---- the screen

    private void go(String path) {
        if (!ready) { // the page is still loading: it is told when it is there
            wanted = path;
            if (open != null) {
                open.setText(R.string.notice_opening);
                open.setEnabled(false);
                home.setEnabled(false);
            }
            return;
        }
        wanted = null;
        hide();
        web.evaluateJavascript("window.sfLaunch && window.sfLaunch.go(" + JSONObject.quote(path) + ")", null);
    }

    private void hide() {
        main.removeCallbacks(giveUp);
        back.setEnabled(false);
        if (card == null) return;
        ViewGroup parent = (ViewGroup) card.getParent();
        if (parent != null) parent.removeView(card);
        card = null;
        open = null;
        home = null;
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

    private Button button(int label, int fill, int colour) {
        Button button = new Button(activity);
        button.setText(label);
        button.setAllCaps(false);
        button.setTextSize(16);
        button.setTextColor(colour);
        GradientDrawable shape = new GradientDrawable();
        shape.setColor(fill);
        shape.setCornerRadius(dp(24));
        shape.setStroke(dp(1), 0xFF2F4B7C);
        button.setBackground(shape);
        button.setStateListAnimator(null);
        button.setMinHeight(dp(48));
        return button;
    }

    /** The colours of the web app (styles.scss): page, header, navy. */
    private void show(String title, String body) {
        hide();
        ViewGroup content = activity.findViewById(android.R.id.content);
        if (content == null) return;

        LinearLayout screen = new LinearLayout(activity);
        screen.setOrientation(LinearLayout.VERTICAL);
        screen.setBackgroundColor(0xFFFFFBE9);
        screen.setClickable(true); // nothing under it is touched
        screen.setFitsSystemWindows(false);

        TextView app = text(activity.getString(R.string.app_name), 18, 0xFF2F4B7C, true);
        app.setGravity(Gravity.CENTER);
        app.setBackgroundColor(0xFFFDE6C6);
        int status = activity.getResources().getIdentifier("status_bar_height", "dimen", "android");
        int top = status > 0 ? activity.getResources().getDimensionPixelSize(status) : 0;
        app.setPadding(dp(16), top + dp(14), dp(16), dp(14));
        screen.addView(app, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        LinearLayout box = new LinearLayout(activity);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(dp(16), dp(16), dp(16), dp(8));
        GradientDrawable white = new GradientDrawable();
        white.setColor(0xFFFFFFFF);
        white.setCornerRadius(dp(12));
        white.setStroke(dp(1), 0xFFF1CFA0);
        box.setBackground(white);
        box.addView(text(title, 18, 0xFF1F2430, true));
        if (body != null && !body.isEmpty()) box.addView(text(body, 16, 0xFF1F2430, false));
        LinearLayout.LayoutParams boxAt = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        boxAt.setMargins(dp(16), dp(16), dp(16), dp(16));
        screen.addView(box, boxAt);

        open = button(R.string.notice_open, 0xFF2F4B7C, 0xFFFFFFFF);
        open.setOnClickListener(v -> go(url));
        home = button(R.string.notice_home, 0xFFFFFFFF, 0xFF2F4B7C);
        home.setOnClickListener(v -> go("/"));
        for (Button button : new Button[] { open, home }) {
            LinearLayout.LayoutParams at = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            at.setMargins(dp(16), 0, dp(16), dp(10));
            screen.addView(button, at);
        }

        card = screen;
        content.addView(screen, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        back.setEnabled(true);
        main.postDelayed(giveUp, GIVE_UP_MS);
    }
}
