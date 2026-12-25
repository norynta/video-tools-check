package com.norynta.phone;

import ai.onnxruntime.OnnxTensor;
import ai.onnxruntime.OrtEnvironment;
import ai.onnxruntime.OrtSession;
import ai.onnxruntime.TensorInfo;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.net.Uri;
import android.os.Build;
import android.provider.MediaStore;
import android.util.Base64;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.FloatBuffer;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.security.MessageDigest;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONArray;
import org.json.JSONObject;

/** Runs the voice models on the phone's own engine and saves finished files to the gallery. */
@CapacitorPlugin(name = "Phone")
public class PhonePlugin extends Plugin {
    private final Map<String, OrtSession> models = new ConcurrentHashMap<>();
    private final ExecutorService net = Executors.newFixedThreadPool(3), work = Executors.newSingleThreadExecutor();

    private File fetch(String link) throws Exception {
        URL url = new URL(link);
        if (!"https".equals(url.getProtocol()) || !"huggingface.co".equals(url.getHost())) throw new Exception("This address is not allowed.");
        StringBuilder name = new StringBuilder();
        byte[] h = MessageDigest.getInstance("SHA-256").digest(link.getBytes(StandardCharsets.UTF_8));
        for (int i = 0; i < 12; i++) name.append(String.format("%02x", h[i]));
        File dir = new File(getContext().getNoBackupFilesDir(), "models"), to = new File(dir, name.toString()), part = new File(dir, name + ".part");
        if (to.exists()) return to;
        dir.mkdirs();
        HttpURLConnection c = null;
        for (int hop = 0; ; hop++) { // the files are served from another address of the same service
            c = (HttpURLConnection) url.openConnection();
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(20000);
            c.setReadTimeout(30000);
            int code = c.getResponseCode();
            if (code == 200) break;
            String next = c.getHeaderField("Location");
            c.disconnect();
            if (code < 300 || code > 399 || next == null || hop > 5) throw new Exception("fetch " + code);
            url = new URL(url, next);
            if (!"https".equals(url.getProtocol())) throw new Exception("fetch: not https");
        }
        long total = c.getContentLengthLong(), n = 0, told = 0;
        try (InputStream in = c.getInputStream(); OutputStream out = new FileOutputStream(part)) {
            byte[] b = new byte[65536];
            for (int k; (k = in.read(b)) > 0; ) {
                out.write(b, 0, k);
                n += k;
                if (n - told > 500000 || n == total) { told = n; JSObject p = new JSObject(); p.put("file", link); p.put("loaded", n); p.put("total", Math.max(n, total)); notifyListeners("progress", p); }
            }
        } finally { c.disconnect(); }
        if (total > 0 && n != total) throw new Exception("fetch: the file is not complete");
        if (!part.renameTo(to)) throw new Exception("There is no space for the voice.");
        return to;
    }

    @PluginMethod
    public void open(PluginCall call) {
        String link = call.getString("url", "");
        net.execute(() -> {
            try {
                File f = fetch(link);
                work.execute(() -> {
                    try {
                        if (!models.containsKey(link)) {
                            OrtSession.SessionOptions o = new OrtSession.SessionOptions();
                            o.setIntraOpNumThreads(Math.max(1, Math.min(4, Runtime.getRuntime().availableProcessors() - 1)));
                            models.put(link, OrtEnvironment.getEnvironment().createSession(f.getPath(), o));
                        }
                        JSObject r = new JSObject(); r.put("id", link); call.resolve(r);
                    } catch (Throwable e) { f.delete(); call.reject(String.valueOf(e.getMessage())); }
                });
            } catch (Throwable e) { call.reject(String.valueOf(e.getMessage())); }
        });
    }

    @PluginMethod
    public void text(PluginCall call) {
        net.execute(() -> {
            try { JSObject r = new JSObject(); r.put("text", new String(Files.readAllBytes(fetch(call.getString("url", "")).toPath()), StandardCharsets.UTF_8)); call.resolve(r); }
            catch (Throwable e) { call.reject(String.valueOf(e.getMessage())); }
        });
    }

    @PluginMethod
    public void run(PluginCall call) {
        work.execute(() -> {
            Map<String, OnnxTensor> in = new HashMap<>();
            try {
                OrtSession s = models.get(call.getString("id", ""));
                if (s == null) throw new Exception("The model is not open.");
                OrtEnvironment env = OrtEnvironment.getEnvironment();
                JSArray list = call.getArray("inputs");
                for (int i = 0; i < list.length(); i++) {
                    JSONObject x = list.getJSONObject(i);
                    JSONArray d = x.getJSONArray("dims");
                    long[] dims = new long[d.length()];
                    for (int k = 0; k < dims.length; k++) dims[k] = d.getLong(k);
                    byte[] raw = Base64.decode(x.getString("data"), Base64.DEFAULT);
                    ByteBuffer b = ByteBuffer.allocateDirect(raw.length).order(ByteOrder.nativeOrder());
                    b.put(raw).rewind();
                    in.put(x.getString("name"), "int64".equals(x.getString("type")) ? OnnxTensor.createTensor(env, b.asLongBuffer(), dims) : OnnxTensor.createTensor(env, b.asFloatBuffer(), dims));
                }
                JSArray outs = new JSArray();
                try (OrtSession.Result r = s.run(in)) {
                    for (Map.Entry<String, ai.onnxruntime.OnnxValue> e : r) {
                        if (!(e.getValue() instanceof OnnxTensor)) continue;
                        OnnxTensor t = (OnnxTensor) e.getValue();
                        FloatBuffer fb = t.getFloatBuffer();
                        if (fb == null) continue;
                        ByteBuffer b = ByteBuffer.allocate(fb.remaining() * 4).order(ByteOrder.LITTLE_ENDIAN);
                        b.asFloatBuffer().put(fb);
                        JSONArray dims = new JSONArray();
                        for (long n : ((TensorInfo) t.getInfo()).getShape()) dims.put(n);
                        JSObject o = new JSObject(); o.put("name", e.getKey()); o.put("dims", dims); o.put("data", Base64.encodeToString(b.array(), Base64.NO_WRAP));
                        outs.put(o);
                    }
                }
                JSObject done = new JSObject(); done.put("outputs", outs); call.resolve(done);
            } catch (Throwable e) { call.reject(String.valueOf(e.getMessage())); }
            finally { for (OnnxTensor t : in.values()) t.close(); }
        });
    }

    @PluginMethod
    public void saveMedia(PluginCall call) {
        net.execute(() -> {
            try {
                if (Build.VERSION.SDK_INT < 29) throw new Exception("Use Share on this Android version.");
                String mime = call.getString("mime", "video/mp4");
                boolean video = mime.startsWith("video");
                ContentResolver cr = getContext().getContentResolver();
                ContentValues v = new ContentValues();
                v.put(MediaStore.MediaColumns.DISPLAY_NAME, call.getString("name", "video.mp4"));
                v.put(MediaStore.MediaColumns.MIME_TYPE, mime);
                v.put(MediaStore.MediaColumns.RELATIVE_PATH, (video ? "Movies" : "Pictures") + "/Clipwren");
                v.put(MediaStore.MediaColumns.IS_PENDING, 1);
                Uri to = cr.insert(video ? MediaStore.Video.Media.EXTERNAL_CONTENT_URI : MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v);
                if (to == null) throw new Exception("The gallery did not accept this file.");
                try (InputStream in = new FileInputStream(new File(Uri.parse(call.getString("path", "")).getPath())); OutputStream out = cr.openOutputStream(to)) {
                    byte[] b = new byte[65536];
                    for (int k; (k = in.read(b)) > 0; ) out.write(b, 0, k);
                } catch (Exception e) { cr.delete(to, null, null); throw e; }
                v.clear(); v.put(MediaStore.MediaColumns.IS_PENDING, 0); cr.update(to, v, null, null);
                call.resolve();
            } catch (Throwable e) { call.reject(String.valueOf(e.getMessage())); }
        });
    }
}
