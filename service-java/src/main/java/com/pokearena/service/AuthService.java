package com.pokearena.service;

import com.pokearena.dto.AuthDtos.AuthResponse;
import com.pokearena.dto.AuthDtos.LoginRequest;
import com.pokearena.dto.AuthDtos.RegisterRequest;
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
    private final TrainerRepository trainers;
    private final PasswordEncoder passwords;
    private final JwtService jwt;

    public AuthService(TrainerRepository trainers, PasswordEncoder passwords, JwtService jwt) {
        this.trainers = trainers;
        this.passwords = passwords;
        this.jwt = jwt;
    }

    @Transactional
    public AuthResponse register(RegisterRequest request) {
        String username = request.username().trim().toLowerCase();
        String email = request.email().trim().toLowerCase();
        if (trainers.existsByUsernameOrEmail(username, email)) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT, "Username or email already exists");
        }

        // Guardamos el hash de la contraseña, que después sirve para comprobar el acceso.
        String passwordHash = passwords.encode(request.password());
        Trainer trainer = new Trainer(username, email, passwordHash);
        Trainer savedTrainer = trainers.save(trainer);
        String token = jwt.issue(savedTrainer);
        return new AuthResponse(token, savedTrainer.getUsername());
    }

    @Transactional(readOnly = true)
    public AuthResponse login(LoginRequest request) {
        String username = request.username().trim().toLowerCase();
        Trainer trainer =
                trainers.findByUsername(username)
                        .orElseThrow(() ->
                                new ResponseStatusException(
                                        HttpStatus.UNAUTHORIZED, "Invalid credentials"));

        if (!passwords.matches(request.password(), trainer.getPasswordHash())) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid credentials");
        }
        String token = jwt.issue(trainer);
        return new AuthResponse(token, trainer.getUsername());
    }
}
