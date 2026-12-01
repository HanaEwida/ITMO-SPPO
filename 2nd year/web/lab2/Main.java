package lab2;

import com.fastcgi.FCGIInterface;

import java.io.IOException;
import java.io.PrintStream;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;


public class Main {
    private static final int MAX_BODY = 1_000_000; 
    private static final DateTimeFormatter TIME_FMT = DateTimeFormatter.ofPattern("dd.MM.yyyy HH:mm:ss");

    
    private static final class Entry {
        final String x, y, r, currentTime;
        final boolean hit;
        final long execNs;

        Entry(String x, String y, String r, boolean hit, String currentTime, long execNs) {
            this.x = x;
            this.y = y;
            this.r = r;
            this.hit = hit;
            this.currentTime = currentTime;
            this.execNs = execNs;
        }

        String toJson() {
            
            return "{\"x\":\"" + x + "\",\"y\":\"" + y + "\",\"r\":\"" + r + "\",\"hit\":" + hit
                    + ",\"currentTime\":\"" + currentTime + "\",\"execTimeNs\":" + execNs + "}";
        }
    }

    
    private static final List<Entry> history = new ArrayList<>();

    public static void main(String[] args) {
        FCGIInterface fcgi = new FCGIInterface();
        while (fcgi.FCGIaccept() >= 0) {
            long start = System.nanoTime();
            try {
                handle(start);
            } catch (Exception e) {
                respond(500, "{\"ok\":false,\"error\":\"Внутренняя ошибка сервера\"}");
            }
        }
    }

    private static void handle(long start) throws IOException {
        String method = FCGIInterface.request.params.getProperty("REQUEST_METHOD");
        if ("GET".equals(method)) {
            respond(200, okJson(null, start));
            return;
        }
        if (!"POST".equals(method)) {
            respond(405, errorJson("Поддерживаются только GET и POST", start));
            return;
        }

        String lenStr = FCGIInterface.request.params.getProperty("CONTENT_LENGTH");
        int len;
        try {
            len = lenStr == null ? 0 : Integer.parseInt(lenStr.trim());
        } catch (NumberFormatException e) {
            respond(400, errorJson("Некорректный Content-Length", start));
            return;
        }
        if (len < 0 || len > MAX_BODY) {
            respond(413, errorJson("Слишком большой запрос", start));
            return;
        }
        String body = new String(System.in.readNBytes(len), StandardCharsets.UTF_8);
        Map<String, String> form = Params.parseForm(body);

        if ("clear".equals(form.get("action"))) {
            synchronized (history) {
                history.clear();
            }
            respond(200, okJson(null, start));
            return;
        }

        Params p;
        try {
            p = Params.validate(form);
        } catch (Params.ValidationException e) {
            respond(400, errorJson(e.getMessage(), start));
            return;
        }

        boolean hit = Area.contains(p.x, p.y, p.r);
        Entry entry = new Entry(plain(p.x), plain(p.y), plain(p.r), hit,
                ZonedDateTime.now().format(TIME_FMT), System.nanoTime() - start);
        synchronized (history) {
            history.add(0, entry);
        }
        respond(200, okJson(entry, start));
    }

    private static String plain(BigDecimal v) {
        return v.stripTrailingZeros().toPlainString().replaceFirst("^-0$", "0");
    }

    private static String okJson(Entry last, long start) {
        StringBuilder sb = new StringBuilder("{\"ok\":true");
        if (last != null) sb.append(",\"result\":").append(last.toJson());
        sb.append(",\"history\":[");
        synchronized (history) {
            for (int i = 0; i < history.size(); i++) {
                if (i > 0) sb.append(',');
                sb.append(history.get(i).toJson());
            }
        }
        sb.append("],\"serverTime\":\"").append(ZonedDateTime.now().format(TIME_FMT))
                .append("\",\"execTimeNs\":").append(System.nanoTime() - start).append('}');
        return sb.toString();
    }

    private static String errorJson(String message, long start) {
        return "{\"ok\":false,\"error\":\"" + message.replace("\\", "/").replace("\"", "'")
                + "\",\"serverTime\":\"" + ZonedDateTime.now().format(TIME_FMT)
                + "\",\"execTimeNs\":" + (System.nanoTime() - start) + "}";
    }

    private static String reason(int status) {
        switch (status) {
            case 200: return "OK";
            case 400: return "Bad Request";
            case 405: return "Method Not Allowed";
            case 413: return "Payload Too Large";
            default:  return "Internal Server Error";
        }
    }

    
    private static void respond(int status, String json) {
        byte[] bytes = json.getBytes(StandardCharsets.UTF_8);
        
        
        String head = "HTTP/1.1 " + status + " " + reason(status) + "\r\n"
                + "Content-Type: application/json; charset=UTF-8\r\n"
                + "Cache-Control: no-store\r\n"
                + "Content-Length: " + bytes.length + "\r\n\r\n";
        byte[] h = head.getBytes(StandardCharsets.US_ASCII);
        PrintStream out = System.out;
        out.write(h, 0, h.length);
        out.write(bytes, 0, bytes.length);
        out.flush();
    }
}
