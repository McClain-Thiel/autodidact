import unittest


class TestGradientDescent(unittest.TestCase):
    xs = [1.0, 2.0, 3.0, 4.0]
    ys = [3.0, 6.0, 9.0, 12.0]

    def test_gradient_is_mean(self):
        # At w = 0 the mean gradient is -2 * mean(x * y) = -2 * 22.5 = -45.
        self.assertAlmostEqual(gradient(0.0, self.xs, self.ys), -45.0)

    def test_gradient_zero_at_optimum(self):
        self.assertAlmostEqual(gradient(3.0, self.xs, self.ys), 0.0)

    def test_fit_recovers_slope(self):
        self.assertAlmostEqual(fit(self.xs, self.ys), 3.0, places=4)
