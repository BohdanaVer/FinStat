package com.finstat.backend.hr;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

interface ProfessionRepository extends JpaRepository<Profession, UUID> {

    List<Profession> findAllByOrderByName();

    boolean existsByName(String name);

    boolean existsByNameAndIdNot(String name, UUID id);
}
