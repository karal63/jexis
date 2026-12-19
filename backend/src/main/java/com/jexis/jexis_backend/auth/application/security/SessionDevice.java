package com.jexis.jexis_backend.auth.application.security;

import ua_parser.Parser;

/** Best-effort labels only. The client controls this header. */
record SessionDevice(String browser, String os, String type) {
    private static final Parser PARSER = new Parser();

    static SessionDevice from(String header) {
        if (header == null || header.isBlank() || header.length() > 512) {
            return new SessionDevice(null, null, "UNKNOWN");
        }
        String browser = label(PARSER.parseUserAgent(header).family);
        String os = label(PARSER.parseOS(header).family);
        if ("Mac OS X".equals(os)) os = "macOS";
        if ("Mobile Safari".equals(browser)) browser = "Safari";
        if ("Chrome Mobile".equals(browser) || "Chrome Mobile iOS".equals(browser)) browser = "Chrome";
        if ("Firefox Mobile".equals(browser) || "Firefox iOS".equals(browser)) browser = "Firefox";

        String type = "UNKNOWN";
        if (header.contains("iPad") || header.contains("Tablet")
                || ("Android".equals(os) && !header.contains("Mobile"))) {
            type = "TABLET";
        } else if (header.contains("Mobile") || "iOS".equals(os) || "Android".equals(os)) {
            type = "MOBILE";
        } else if (os != null && (os.startsWith("Windows") || os.equals("macOS")
                || os.equals("Linux") || os.equals("Chrome OS") || os.equals("Ubuntu"))) {
            type = "DESKTOP";
        }
        return new SessionDevice(browser, os, type);
    }

    private static String label(String family) {
        return family == null || family.isBlank() || family.equals("Other") || family.length() > 64
                ? null : family;
    }
}
