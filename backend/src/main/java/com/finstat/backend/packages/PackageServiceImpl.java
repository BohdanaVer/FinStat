package com.finstat.backend.packages;

import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
class PackageServiceImpl implements PackageService {

    private final MedicalPackageRepository repo;

    @Override
    @Transactional(readOnly = true)
    public List<PackageDto> getAll() {
        return repo.findAllByOrderByCode().stream()
                .map(p -> new PackageDto(p.getId(), p.getCode(), p.getName()))
                .toList();
    }

    @Override
    @Transactional
    public PackageDto create(CreatePackageRequest req) {
        if (req.code() == null || req.code().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Package code is required");
        }
        String code = req.code().trim();
        if (repo.existsByCode(code)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Package with code '" + code + "' already exists");
        }
        MedicalPackage pkg = new MedicalPackage();
        pkg.setCode(code);
        MedicalPackage saved = repo.save(pkg);
        return new PackageDto(saved.getId(), saved.getCode(), saved.getName());
    }

    @Override
    @Transactional
    public void delete(UUID id) {
        if (!repo.existsById(id)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Package not found: " + id);
        }
        repo.deleteById(id);
    }
}
