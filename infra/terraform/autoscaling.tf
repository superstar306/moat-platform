# Scale on CPU: the gateway is I/O bound but streams and caching add load during busy sprint planning.
locals {
  scalable_services = {
    backend = { service = aws_ecs_service.backend.name, min = var.backend_desired_count, max = var.backend_desired_count * 4 }
    litellm = { service = aws_ecs_service.litellm.name, min = var.litellm_desired_count, max = var.litellm_desired_count * 4 }
  }
}

resource "aws_appautoscaling_target" "service" {
  for_each           = local.scalable_services
  service_namespace  = "ecs"
  scalable_dimension = "ecs:service:DesiredCount"
  resource_id        = "service/${aws_ecs_cluster.main.name}/${each.value.service}"
  min_capacity       = each.value.min
  max_capacity       = each.value.max
}

resource "aws_appautoscaling_policy" "cpu" {
  for_each           = local.scalable_services
  name               = "${local.name}-${each.key}-cpu"
  policy_type        = "TargetTrackingScaling"
  service_namespace  = aws_appautoscaling_target.service[each.key].service_namespace
  scalable_dimension = aws_appautoscaling_target.service[each.key].scalable_dimension
  resource_id        = aws_appautoscaling_target.service[each.key].resource_id

  target_tracking_scaling_policy_configuration {
    target_value       = 60
    scale_in_cooldown  = 300
    scale_out_cooldown = 60

    predefined_metric_specification {
      predefined_metric_type = "ECSServiceAverageCPUUtilization"
    }
  }
}
