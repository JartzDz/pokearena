package com.pokearena.repository;

import com.pokearena.model.Trainer;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface TrainerRepository extends JpaRepository<Trainer, Long> {
    Optional<Trainer> findByUsername(String username);
    boolean existsByUsernameOrEmail(String username, String email);
}

