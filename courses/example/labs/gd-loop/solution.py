def gradient(w, xs, ys):
    # d/dw of mean((w*x - y)^2)
    return sum(2 * (w * x - y) * x for x, y in zip(xs, ys)) / len(xs)


def fit(xs, ys, lr=0.05, steps=200):
    w = 0.0
    for _ in range(steps):
        w = w - lr * gradient(w, xs, ys)
    return w
