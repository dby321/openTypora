package com.opentypora.idea;

import java.io.File;
import java.util.prefs.Preferences;

final class OpenTyporaConfig {
    private static final String KEY = "openTyporaExecutable";

    private OpenTyporaConfig() {}

    private static Preferences prefs() {
        return Preferences.userNodeForPackage(OpenTyporaConfig.class);
    }

    static String configuredPath() {
        String value = prefs().get(KEY, "").trim();
        return value.isEmpty() ? null : value;
    }

    static void setConfiguredPath(String path) {
        prefs().put(KEY, path == null ? "" : path.trim());
    }

    static String resolveExecutable() {
        String configured = configuredPath();
        if (configured != null) {
            File file = new File(configured);
            if (file.isFile()) return file.getAbsolutePath();
        }
        String env = System.getenv("OPENTYPORA_PATH");
        if (env != null && !env.trim().isEmpty()) {
            File file = new File(env.trim());
            if (file.isFile()) return file.getAbsolutePath();
        }
        String pathEnv = System.getenv("PATH");
        if (pathEnv != null) {
            String[] names = System.getProperty("os.name", "").toLowerCase().contains("win")
                ? new String[]{"openTypora.exe", "openTypora.cmd", "openTypora.bat"}
                : new String[]{"openTypora", "open-typora"};
            for (String dir : pathEnv.split(File.pathSeparator)) {
                if (dir == null || dir.trim().isEmpty()) continue;
                for (String name : names) {
                    File candidate = new File(dir, name);
                    if (candidate.isFile()) return candidate.getAbsolutePath();
                }
            }
        }
        return null;
    }
}
