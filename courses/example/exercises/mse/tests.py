def test_value():
    """MSE value"""
    assert abs(mse([1.0, 2.0, 3.0], [1.0, 2.0, 5.0]) - 4 / 3) < 1e-9


def test_zero_at_target():
    """Zero loss and gradient at the target"""
    assert mse([0.5, -1.0], [0.5, -1.0]) == 0
    assert mse_grad([0.5, -1.0], [0.5, -1.0]) == [0, 0]


def test_gradient_matches_finite_difference():
    """Gradient matches a finite difference"""
    pred, target, eps = [0.3, -1.2, 2.0], [0.0, 1.0, 2.5], 1e-6
    grad = mse_grad(pred, target)
    for i in range(len(pred)):
        bumped = list(pred)
        bumped[i] += eps
        numeric = (mse(bumped, target) - mse(pred, target)) / eps
        assert abs(numeric - grad[i]) < 1e-4
