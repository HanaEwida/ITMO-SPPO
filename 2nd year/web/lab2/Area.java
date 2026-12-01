package lab2;

import java.math.BigDecimal;

/**
 * The shaded area from the variant picture (all boundaries inclusive):
 *  - II quadrant : quarter disk, x^2 + y^2 <= R^2
 *  - III quadrant: triangle with vertices (-R/2, 0), (0, 0), (0, -R)
 *  - IV quadrant : rectangle  0 <= x <= R/2, -R <= y <= 0
 *  - I quadrant  : empty
 * BigDecimal is used so that boundary points (e.g. 0.6, 0.8, R=1) are exact.
 */
public final class Area {
    private static final BigDecimal TWO = BigDecimal.valueOf(2);

    private Area() {}

    public static boolean contains(BigDecimal x, BigDecimal y, BigDecimal r) {
        BigDecimal halfR = r.divide(TWO);            // exact for finite decimals
        int sx = x.signum();
        int sy = y.signum();

        if (sx <= 0 && sy >= 0) {                    // II quadrant (incl. axes): quarter disk
            return x.multiply(x).add(y.multiply(y)).compareTo(r.multiply(r)) <= 0;
        }
        if (sx <= 0 && sy <= 0) {                    // III quadrant: triangle
            if (x.compareTo(halfR.negate()) < 0) return false;
            // line through (-R/2, 0) and (0, -R):  y = -2x - R ; area is above it
            BigDecimal line = x.multiply(TWO).negate().subtract(r);
            return y.compareTo(line) >= 0;
        }
        if (sx >= 0 && sy <= 0) {                    // IV quadrant: rectangle
            return x.compareTo(halfR) <= 0 && y.compareTo(r.negate()) >= 0;
        }
        return false;                                // I quadrant (x > 0, y > 0)
    }
}
