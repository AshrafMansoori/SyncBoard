
import api from "./api";

// User type
export interface User {
  id: string;
  name: string;
  email: string;
  createdAt: string;
}

// Signup request
export interface SignupData {
  name: string;
  email: string;
  password: string;
}

// Login request
export interface LoginData {
  email: string;
  password: string;
}

// Signup API
export async function signupUser(data: SignupData) {
  const response = await api.post("/auth/signup", data);
  return response.data;
}

// Login API
export async function loginUser(data: LoginData) {
  const response = await api.post("/auth/login", data);
  return response.data;
}

// Logout API
export async function logoutUser() {
  const response = await api.post("/auth/logout");
  return response.data;
}

// Get logged-in user
export async function getCurrentUser() {
  const response = await api.get("/users/me");
  return response.data;
}

export async function updateProfile(name: string): Promise<User> {
  const response = await api.patch("/users/me", { name });
  return response.data.data;
}

export async function changePassword(data: {
  currentPassword: string;
  newPassword: string;
}): Promise<void> {
  await api.put("/users/me/password", data);
}

