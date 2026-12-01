package lab2;

import java.math.BigDecimal;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * Parsing and validation of the POST body (application/x-www-form-urlencoded).
 * Numbers are kept as BigDecimal with ALL their digits (no limit on the number of
 * decimal places), and both "1.5" and "1,5" are accepted.
 *
 * source=form  (default): X must be one of -4..4 (radio buttons), Y in [-3; 3], R in [1; 4]
 * source=graph (click)  : X and Y may be any numbers (the click can be anywhere), R in [1; 4]
 */
public final class Params {
    /** Any length of integer and fractional part — precision is NOT limited. */
    private static final Pattern DEC_PATTERN = Pattern.compile("^-?\\d+([.,]\\d+)?$");

    private static final BigDecimal X_MIN = BigDecimal.valueOf(-4), X_MAX = BigDecimal.valueOf(4);
    private static final BigDecimal Y_MIN = BigDecimal.valueOf(-3), Y_MAX = BigDecimal.valueOf(3);
    private static final BigDecimal R_MIN = BigDecimal.ONE,         R_MAX = BigDecimal.valueOf(4);

    public final BigDecimal x;
    public final BigDecimal y;
    public final BigDecimal r;

    private Params(BigDecimal x, BigDecimal y, BigDecimal r) {
        this.x = x;
        this.y = y;
        this.r = r;
    }

    /** Thrown for any invalid input; the message is shown to the user as is. */
    public static final class ValidationException extends Exception {
        public ValidationException(String message) {
            super(message);
        }
    }

    public static Map<String, String> parseForm(String body) {
        Map<String, String> map = new HashMap<>();
        if (body == null || body.isEmpty()) return map;
        for (String pair : body.split("&")) {
            if (pair.isEmpty()) continue;
            int eq = pair.indexOf('=');
            String key = eq < 0 ? pair : pair.substring(0, eq);
            String val = eq < 0 ? "" : pair.substring(eq + 1);
            map.put(URLDecoder.decode(key, StandardCharsets.UTF_8),
                    URLDecoder.decode(val, StandardCharsets.UTF_8));
        }
        return map;
    }

    public static Params validate(Map<String, String> form) throws ValidationException {
        boolean fromGraph = "graph".equals(form.get("source"));

        BigDecimal x = decimal(required(form, "x"), "X");
        BigDecimal y = decimal(required(form, "y"), "Y");
        BigDecimal r = decimal(required(form, "r"), "R");

        if (!fromGraph) {
            boolean isInteger = x.signum() == 0 || x.stripTrailingZeros().scale() <= 0;
            if (!isInteger || x.compareTo(X_MIN) < 0 || x.compareTo(X_MAX) > 0) {
                throw new ValidationException("X должен быть одним из значений: -4, -3, -2, -1, 0, 1, 2, 3, 4");
            }
            if (y.compareTo(Y_MIN) < 0 || y.compareTo(Y_MAX) > 0) {
                throw new ValidationException("Y должен быть в диапазоне от -3 до 3");
            }
        }
        if (r.compareTo(R_MIN) < 0 || r.compareTo(R_MAX) > 0) {
            throw new ValidationException("R должен быть в диапазоне от 1 до 4");
        }
        return new Params(x, y, r);
    }

    private static String required(Map<String, String> form, String name) throws ValidationException {
        String v = form.get(name);
        if (v == null || v.trim().isEmpty()) {
            throw new ValidationException("Не передано значение " + name.toUpperCase());
        }
        return v.trim();
    }

    private static BigDecimal decimal(String s, String name) throws ValidationException {
        if (!DEC_PATTERN.matcher(s).matches()) {
            throw new ValidationException(name + " должен быть числом (например, 1.5 или -2,3)");
        }
        return new BigDecimal(s.replace(',', '.'));
    }
}
