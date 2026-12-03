def mse(pred, target):
    n = len(pred)
    return sum((p - t) ** 2 for p, t in zip(pred, target)) / n


def mse_grad(pred, target):
    n = len(pred)
    return [2 * (p - t) / n for p, t in zip(pred, target)]
