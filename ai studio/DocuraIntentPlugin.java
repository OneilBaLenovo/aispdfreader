package com.docura.app;

import android.content.ContentResolver;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.provider.OpenableColumns;
import android.webkit.MimeTypeMap;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(name = "DocuraIntent")
public class DocuraIntentPlugin extends Plugin {

    private final ExecutorService executor =
            Executors.newSingleThreadExecutor();

    @Override
    public void load() {
        super.load();
        processIntent(getActivity().getIntent());
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        processIntent(intent);
    }

    private void processIntent(Intent intent) {
        if (intent == null) return;

        Uri uri = null;

        if (Intent.ACTION_VIEW.equals(intent.getAction())) {
            uri = intent.getData();
        } else if (Intent.ACTION_SEND.equals(intent.getAction())) {
            uri = intent.getParcelableExtra(Intent.EXTRA_STREAM);
        }

        if (uri == null) return;

        if (!"content".equals(uri.getScheme())
                && !"file".equals(uri.getScheme())) {
            return;
        }

        final Uri targetUri = uri;
        final String fallbackMime = intent.getType();

        executor.execute(() -> {
            try {
                JSObject result = copyToCache(
                        targetUri, fallbackMime);

                notifyListeners("fileOpened", result, true);

            } catch (Exception e) {
                JSObject error = new JSObject();
                error.put("message", "Unable to open file");
                notifyListeners("fileOpenError", error, true);
            }
        });
    }

    private JSObject copyToCache(
            Uri uri, String fallbackMime) throws Exception {

        ContentResolver resolver =
                getContext().getContentResolver();

        String mimeType = resolver.getType(uri);

        if (mimeType == null || mimeType.isEmpty()) {
            mimeType = fallbackMime;
        }

        if (mimeType == null || mimeType.isEmpty()) {
            mimeType = "application/octet-stream";
        }

        String name = resolveName(resolver, uri);

        if (name == null || name.trim().isEmpty()) {
            name = "document";
        }

        name = name.replaceAll("[\\\\/:*?\"<>|]", "_");

        if (!name.contains(".")) {
            String extension = MimeTypeMap.getSingleton()
                    .getExtensionFromMimeType(mimeType);

            if (extension != null) {
                name += "." + extension;
            }
        }

        File directory = new File(
                getContext().getCacheDir(), "incoming_docs");

        if (!directory.exists() && !directory.mkdirs()) {
            throw new Exception("Cannot create cache directory");
        }

        String extension = "";
        int dot = name.lastIndexOf('.');

        if (dot >= 0) {
            extension = name.substring(dot);
        }

        File output = new File(
                directory,
                UUID.randomUUID().toString() + extension
        );

        long size = 0;

        try (InputStream input = resolver.openInputStream(uri);
             FileOutputStream out = new FileOutputStream(output)) {

            if (input == null) {
                throw new Exception("Cannot read file");
            }

            byte[] buffer = new byte[16384];
            int count;

            while ((count = input.read(buffer)) != -1) {
                out.write(buffer, 0, count);
                size += count;
            }

        } catch (Exception e) {
            output.delete();
            throw e;
        }

        JSObject result = new JSObject();
        result.put("path", output.getAbsolutePath());
        result.put("name", name);
        result.put("mimeType", mimeType);
        result.put("size", size);

        return result;
    }

    private String resolveName(ContentResolver resolver, Uri uri) {

        if ("content".equals(uri.getScheme())) {
            try (Cursor cursor = resolver.query(
                    uri,
                    new String[]{OpenableColumns.DISPLAY_NAME},
                    null, null, null)) {

                if (cursor != null && cursor.moveToFirst()) {
                    int index = cursor.getColumnIndex(
                            OpenableColumns.DISPLAY_NAME);

                    if (index >= 0) {
                        return cursor.getString(index);
                    }
                }

            } catch (Exception ignored) {
            }
        }

        return uri.getLastPathSegment();
    }

    @Override
    protected void handleOnDestroy() {
        executor.shutdown();
        super.handleOnDestroy();
    }
}