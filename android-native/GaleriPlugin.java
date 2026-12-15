package com.sal.kotamini;

import android.Manifest;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;

/**
 * Menyimpan foto kamera game ke galeri HP, album "Kota Mini".
 * Android 10 ke atas tidak butuh izin apa pun; Android 8-9 meminta izin penyimpanan sekali.
 * Dipanggil dari game: Capacitor.nativePromise('Galeri', 'simpan', { data: base64 JPEG, nama })
 */
@CapacitorPlugin(name = "Galeri", permissions = @Permission(alias = "simpan", strings = { Manifest.permission.WRITE_EXTERNAL_STORAGE }))
public class GaleriPlugin extends Plugin {

    private static final String ALBUM = "Kota Mini";

    @PluginMethod
    public void simpan(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q && getPermissionState("simpan") != PermissionState.GRANTED) {
            requestPermissionForAlias("simpan", call, "setelahIzin");
            return;
        }
        execute(() -> tulis(call));
    }

    @PermissionCallback
    private void setelahIzin(PluginCall call) {
        if (getPermissionState("simpan") == PermissionState.GRANTED) execute(() -> tulis(call));
        else call.reject("Izin penyimpanan ditolak");
    }

    private void tulis(PluginCall call) {
        String data = call.getString("data", "");
        String nama = call.getString("nama", "kota-mini").replaceAll("[^A-Za-z0-9._-]", "-");
        if (!nama.endsWith(".jpg")) nama += ".jpg";
        try {
            byte[] foto = Base64.decode(data, Base64.DEFAULT);
            // hanya gambar JPEG yang boleh ditulis ke galeri
            if (foto.length < 4 || (foto[0] & 0xFF) != 0xFF || (foto[1] & 0xFF) != 0xD8) throw new IOException("Bukan foto JPEG");
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) keMediaStore(foto, nama);
            else keFolder(foto, nama);
            JSObject hasil = new JSObject();
            hasil.put("nama", nama);
            call.resolve(hasil);
        } catch (IOException | IllegalArgumentException | SecurityException e) {
            call.reject("Foto tidak bisa disimpan: " + e.getMessage());
        }
    }

    private void keMediaStore(byte[] foto, String nama) throws IOException {
        ContentResolver resolver = getContext().getContentResolver();
        ContentValues info = new ContentValues();
        info.put(MediaStore.Images.Media.DISPLAY_NAME, nama);
        info.put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg");
        info.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/" + ALBUM);
        info.put(MediaStore.Images.Media.IS_PENDING, 1);
        Uri uri = resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, info);
        if (uri == null) throw new IOException("Galeri menolak");
        try (OutputStream out = resolver.openOutputStream(uri)) {
            if (out == null) throw new IOException("Galeri tidak bisa ditulis");
            out.write(foto);
        } catch (IOException e) {
            resolver.delete(uri, null, null);
            throw e;
        }
        info.clear();
        info.put(MediaStore.Images.Media.IS_PENDING, 0);
        resolver.update(uri, info, null, null);
    }

    private void keFolder(byte[] foto, String nama) throws IOException {
        File folder = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES), ALBUM);
        if (!folder.isDirectory() && !folder.mkdirs()) throw new IOException("Folder tidak bisa dibuat");
        File file = new File(folder, nama);
        try (FileOutputStream out = new FileOutputStream(file)) {
            out.write(foto);
        }
        MediaScannerConnection.scanFile(getContext(), new String[] { file.getAbsolutePath() }, new String[] { "image/jpeg" }, null);
    }
}
