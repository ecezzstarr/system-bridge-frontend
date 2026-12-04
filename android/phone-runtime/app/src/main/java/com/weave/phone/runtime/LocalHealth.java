package com.weave.phone.runtime;

import java.io.BufferedInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;

/** Foreground-only fixture; no request can select a file, command or target. */
final class LocalHealth {
    static final String PROFILE = "local-health-rehearsal-v1";
    static final String HEALTH = "{\"status\":\"healthy\",\"scope\":\"phone-rehearsal\",\"productionApproved\":false}";
    private ServerSocket listener;

    synchronized int start() throws IOException {
        stop();
        ServerSocket server = new ServerSocket();
        try {
            server.bind(new InetSocketAddress(InetAddress.getByName("127.0.0.1"), 0), 4);
            listener = server;
            new Thread(() -> serve(server), "weave-loopback").start();
            return server.getLocalPort();
        } catch (IOException e) {
            server.close();
            throw e;
        }
    }

    synchronized void stop() {
        if (listener != null) {
            try { listener.close(); } catch (IOException ignored) {}
            listener = null;
        }
    }

    private static void serve(ServerSocket server) {
        while (!server.isClosed()) {
            try (Socket socket = server.accept()) {
                socket.setSoTimeout(1000);
                String line = readHeader(new BufferedInputStream(socket.getInputStream()));
                String status = allowed(line) ? "200 OK" : "404 Not Found";
                byte[] body = (allowed(line) ? HEALTH : "{}").getBytes(StandardCharsets.US_ASCII);
                socket.getOutputStream().write(("HTTP/1.1 " + status + "\r\nContent-Type: application/json\r\n"
                    + "Connection: close\r\nCache-Control: no-store\r\nContent-Length: " + body.length + "\r\n\r\n")
                    .getBytes(StandardCharsets.US_ASCII));
                socket.getOutputStream().write(body);
            } catch (IOException ignored) { /* Closed or malformed local request. */ }
        }
    }

    static boolean allowed(String line) {
        return "GET /health HTTP/1.1".equals(line) || "GET /health HTTP/1.0".equals(line);
    }

    static String readHeader(InputStream in) throws IOException {
        StringBuilder first = new StringBuilder();
        int ends = 0;
        boolean firstLine = true;
        // At most 2 KiB, no body, no keep-alive, and never trust an arbitrary path.
        for (int i = 0; i < 2048; i++) {
            int c = in.read();
            if (c < 0) break;
            ends = c == "\r\n\r\n".charAt(ends) ? ends + 1 : (c == '\r' ? 1 : 0);
            if (firstLine && c != '\r' && c != '\n') {
                if (first.length() >= 128 || c < 32 || c > 126) break;
                first.append((char) c);
            }
            if (c == '\n') firstLine = false;
            if (ends == 4) return first.toString();
        }
        throw new IOException("Unsupported local request");
    }
}
