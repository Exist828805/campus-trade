package com.campus.trade.service;

import com.campus.trade.pojo.BusinessException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Set;
import java.util.UUID;

@Service
public class FileService {
    private static final Set<String> ALLOW_TYPES = Set.of("image/jpeg", "image/png", "image/webp");
    private final Path uploadDir;

    public FileService(@Value("${app.upload-dir}") String uploadDir) {
        this.uploadDir = Path.of(uploadDir).toAbsolutePath().normalize();
    }

    public String upload(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new BusinessException(400, "上传文件不能为空");
        }
        if (!ALLOW_TYPES.contains(file.getContentType())) {
            throw new BusinessException(400, "只支持 JPG、PNG、WEBP 图片");
        }
        try {
            Files.createDirectories(uploadDir);
            String originalName = file.getOriginalFilename() == null ? "" : file.getOriginalFilename();
            String suffix = originalName.contains(".") ? originalName.substring(originalName.lastIndexOf(".")) : "";
            String filename = UUID.randomUUID() + suffix.toLowerCase();
            file.transferTo(uploadDir.resolve(filename));
            return "/uploads/" + filename;
        } catch (IOException e) {
            throw new BusinessException(500, "文件上传失败");
        }
    }
}
