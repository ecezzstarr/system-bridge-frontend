package com.weave.phone.runtime;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.net.Socket;
import java.nio.charset.StandardCharsets;

public class LocalHealthTest {
    private static void require(boolean condition) {
        if (!condition) throw new AssertionError("Phone runtime fixture check failed");
    }
    private static String read(String request) throws Exception {
        return LocalHealth.readHeader(new ByteArrayInputStream(request.getBytes(StandardCharsets.US_ASCII)));
    }
    public static void main(String[] args) throws Exception {
        require(LocalHealth.allowed(read("GET /health HTTP/1.1\r\nHost: localhost\r\n\r\n")));
        require(!LocalHealth.allowed(read("POST /health HTTP/1.1\r\n\r\n")));
        require(!LocalHealth.allowed(read("GET /anything HTTP/1.1\r\n\r\n")));
        try { read("GET /health HTTP/1.1\r\nHeader: " + "x".repeat(2200)); throw new AssertionError(); }
        catch (IOException expected) {}
        if (Boolean.getBoolean("weave.test.live")) {
            LocalHealth server = new LocalHealth();
            int port = server.start();
            try (Socket socket = new Socket("127.0.0.1", port)) {
                socket.setSoTimeout(2000);
                socket.getOutputStream().write("GET /health HTTP/1.1\r\nHost: localhost\r\n\r\n".getBytes(StandardCharsets.US_ASCII));
                String reply = new String(socket.getInputStream().readAllBytes(), StandardCharsets.US_ASCII);
                require(reply.startsWith("HTTP/1.1 200 OK") && reply.endsWith(LocalHealth.HEALTH));
            } finally { server.stop(); }
        }
        System.out.println("Phone runtime limits and fixture response passed.");
    }
}
