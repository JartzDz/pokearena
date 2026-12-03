package com.pokearena.service;

import com.pokearena.dto.AuthDtos.*;
import com.pokearena.model.Trainer;
import com.pokearena.repository.TrainerRepository;
import com.pokearena.security.JwtService;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class AuthService {
    private final TrainerRepository trainers; private final PasswordEncoder passwords; private final JwtService jwt;
    public AuthService(TrainerRepository trainers, PasswordEncoder passwords, JwtService jwt) { this.trainers=trainers;this.passwords=passwords;this.jwt=jwt; }
    @Transactional public AuthResponse register(RegisterRequest request) {
        String username=request.username().trim().toLowerCase(); String email=request.email().trim().toLowerCase();
        if (trainers.existsByUsernameOrEmail(username,email)) throw new ResponseStatusException(HttpStatus.CONFLICT,"Username or email already exists");
        Trainer trainer=trainers.save(new Trainer(username,email,passwords.encode(request.password()))); return new AuthResponse(jwt.issue(trainer),trainer.getUsername());
    }
    @Transactional(readOnly=true) public AuthResponse login(LoginRequest request) {
        Trainer trainer=trainers.findByUsername(request.username().trim().toLowerCase()).orElseThrow(()->new ResponseStatusException(HttpStatus.UNAUTHORIZED,"Invalid credentials"));
        if (!passwords.matches(request.password(),trainer.getPasswordHash())) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED,"Invalid credentials");
        return new AuthResponse(jwt.issue(trainer),trainer.getUsername());
    }
}

