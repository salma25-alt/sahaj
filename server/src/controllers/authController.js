import * as authService from "../services/authService.js";

export async function requestOtp(req, res, next) {
  try {
    const { email } = req.body || {};
    const result = await authService.requestEmailOtp(email);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function verifyOtp(req, res, next) {
  try {
    const { email, otp } = req.body || {};
    const result = await authService.verifyEmailOtp({ rawEmail: email, otp });
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function register(req, res, next) {
  try {
    const result = await authService.registerUser(req.body || {});
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

export async function login(req, res, next) {
  try {
    const { email, password } = req.body || {};
    const result = await authService.loginUser({ rawEmail: email, password });
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function me(req, res, next) {
  try {
    const user = await authService.getCurrentUser(req.userId);
    res.status(200).json({ user });
  } catch (err) {
    next(err);
  }
}