package com.finstat.backend.auth;

public interface AuthService {
    LoginResponse login(LoginRequest request);
    User createUser(CreateUserRequest request);
}
