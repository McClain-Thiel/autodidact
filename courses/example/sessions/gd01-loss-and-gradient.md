---
id: gd01-loss-and-gradient
title: Losses and their gradients
domain: math
objective: Compute a mean squared error and its gradient by hand and in code.
activities:
- type: video
  title: Gradient descent, how neural networks learn
  url: https://www.youtube.com/watch?v=IHZwWFHWa-w
  source: THREEB1B_GD
  minutes: 12
  start: "0:00"
  end: "12:00"
  focus: The cost function as a function of all the weights, and the gradient as the direction of steepest increase.
- type: reading
  source: D2L_GD
  focus: "12.3.1 One-dimensional gradient descent: read until the learning-rate discussion"
  minutes: 15
- type: note
  body: |
    The loss is a function of the **parameters**, not of the data: the data are fixed constants while you train.
    Keep that in mind when you take derivatives below.
- type: check
  questions:
  - id: gd01-mse-value
    type: numeric
    prompt: Predictions `[1, 2, 3]`, targets `[1, 2, 5]`. What is the mean squared error?
    answer: 1.333
    tolerance: 0.01
    explanation: Squared errors are 0, 0 and 4; their mean is 4/3.
  - id: gd01-shape
    type: shape
    prompt: '`X` has shape `(32, 10)` and `w` has shape `(10,)`. What is the shape of `X @ w`?'
    answer: [32]
    explanation: Matrix times vector contracts the shared dimension of size 10.
  - id: gd01-shape-error
    type: shape
    prompt: '`a` has shape `(3, 4)` and `b` has shape `(3,)`. What is the shape of `a + b`?'
    answer: error
    explanation: Broadcasting aligns trailing dimensions, so 4 is compared with 3 and the add raises.
  - id: gd01-multi
    type: multi
    prompt: Which of these are true of the MSE gradient with respect to the predictions?
    options:
    - It is proportional to the residual (prediction − target)
    - It is zero when every prediction equals its target
    - It has the same sign for every example
    - It grows linearly with the size of the error
    answer: [0, 1, 3]
    explanation: ∂L/∂ŷᵢ = (2/n)(ŷᵢ − yᵢ), so the sign depends on each residual.
  - id: gd01-buggy
    type: buggy-line
    prompt: This MSE has one wrong line. Click it.
    code: |
      def mse(pred, target):
          n = len(pred)
          total = 0.0
          for p, t in zip(pred, target):
              total += p - t ** 2
          return total / n
    answer: [5]
    explanation: Operator precedence squares only `t`. It should be `(p - t) ** 2`.
  - id: gd01-order
    type: order
    prompt: Put one gradient descent step in order.
    items:
    - Compute predictions from the current weights
    - Compute the loss
    - Compute the gradient of the loss with respect to the weights
    - Move the weights against the gradient
    explanation: Forward, loss, backward, update.
- type: exercise
  id: mse
---
Optional Markdown notes go here, under the frontmatter. They render below the activities.
