---
id: gd02-the-training-loop
title: The training loop
domain: coding
objective: Write and debug a gradient descent loop, then explain why it converges.
boss: true
activities:
- type: diagnostic
  id: entry
- type: check
  questions:
  - id: gd02-lr
    type: mcq
    prompt: Your loss goes to `nan` within a few steps. What is the first thing to try?
    options: [Train for longer, Lower the learning rate, Add more data, Remove the bias term]
    answer: 1
    explanation: Divergence to `nan` is the classic sign of a step size that overshoots.
- type: lab
  id: gd-loop
- type: interview
  questions:
  - id: gd02-iq-convex
    type: flashcard
    prompt: Why does gradient descent with a small enough fixed step converge on a smooth convex function?
    answer: |
      If the gradient is L-Lipschitz and the step is at most 1/L, each step decreases the loss by at least
      (η/2)‖∇f‖². The loss is bounded below, so the gradient norms must go to zero, and for a convex function a
      zero gradient is a global minimum.
- type: oral
  prompt: Explain one step of gradient descent to someone who knows calculus but not machine learning.
  seconds: 90
  criteria:
  - Names the loss as a function of the parameters
  - Says why we move against the gradient
  - Mentions what the learning rate trades off
- type: project
  title: Build micrograd
  url: https://github.com/karpathy/micrograd
  source: MICROGRAD
  minutes: 240
  parts:
  - Implement a scalar Value with + and * and backward()
  - Train a two-layer MLP on a toy dataset
  note: Optional. Projects never block lesson completion.
---
